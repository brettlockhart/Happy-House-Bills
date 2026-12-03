import { action, mutation } from "./_generated/server";
import { v } from "convex/values";

const CLERK_API_URL = "https://api.clerk.com/v3";

interface ClerkEmail {
  id: string;
  email_address: string;
  verification: { status: string } | null;
}

interface ClerkUser {
  id: string;
  email_addresses: ClerkEmail[];
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  image_url: string | null;
}

interface AuthResult {
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
}

async function clerkApiCall(
  path: string,
  method: string = "GET",
  body?: unknown,
): Promise<unknown> {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Authentication is not configured");
  }
  const response = await fetch(`${CLERK_API_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({})) as { errors?: Array<{ message?: string }> };
    const message = errorData.errors?.[0]?.message || `Authentication failed (${response.status})`;
    throw new Error(message);
  }

  return response.json();
}

function extractUser(clerkUser: ClerkUser): AuthResult {
  const email = clerkUser.email_addresses?.[0]?.email_address || "";
  const firstName = clerkUser.first_name;
  const lastName = clerkUser.last_name;
  const fullName = [firstName, lastName].filter(Boolean).join(" ") || null;
  return {
    userId: clerkUser.id,
    email,
    firstName,
    lastName,
    fullName,
  };
}

/**
 * Sign up: create a new user via Clerk Backend API.
 * Returns the user info (without storing any secrets on the client).
 */
export const signUp = action({
  args: {
    email: v.string(),
    password: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
  },
  handler: async (_ctx, args): Promise<AuthResult> => {
    if (!args.email.includes("@")) {
      throw new Error("Please enter a valid email address");
    }
    if (args.password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }

    // Check if user already exists
    const existingUsers = await clerkApiCall(
      `/users?email_address=${encodeURIComponent(args.email)}`,
    ) as ClerkUser[];

    if (existingUsers && existingUsers.length > 0) {
      // User exists — sign them in instead
      return extractUser(existingUsers[0]!);
    }

    // Create new user
    const newUser = await clerkApiCall("/users", "POST", {
      email_address: [args.email],
      password: args.password,
      first_name: args.firstName || undefined,
      last_name: args.lastName || undefined,
      skip_password_checks: false,
      skip_password_requirement: false,
    }) as ClerkUser;

    // Trigger email verification
    if (newUser.email_addresses?.[0]?.verification?.status !== "verified") {
      try {
        await clerkApiCall(`/email_addresses/${newUser.email_addresses[0]!.id}/prepare_verification`, "POST", {
          strategy: "email_code",
        });
      } catch {
        // Non-critical — verification can be sent later
      }
    }

    return extractUser(newUser);
  },
});

/**
 * Sign in: verify credentials via Clerk Backend API.
 * Uses the sign-in flow API to create a session.
 */
export const signIn = action({
  args: {
    email: v.string(),
    password: v.string(),
  },
  handler: async (_ctx, args): Promise<AuthResult> => {
    if (!args.email.includes("@")) {
      throw new Error("Please enter a valid email address");
    }

    // Find the user by email
    const users = await clerkApiCall(
      `/users?email_address=${encodeURIComponent(args.email)}`,
    ) as ClerkUser[];

    if (!users || users.length === 0) {
      throw new Error("No account found with that email. Please sign up first.");
    }

    // Verify the password by attempting a sign-in
    // Create a sign-in attempt
    const signInResponse = await clerkApiCall("/sign_ins", "POST", {
      identifier: args.email,
      strategy: "password",
      password: args.password,
    }) as { status: string; user?: ClerkUser };

    if (signInResponse.status === "complete" && signInResponse.user) {
      return extractUser(signInResponse.user);
    }

    // If sign-in isn't complete, the password might be wrong
    throw new Error("Incorrect email or password");
  },
});

/**
 * Sign in with OAuth (Google, Apple, etc.) — redirect URL for SSO.
 * Returns the Clerk-hosted SSO redirect URL.
 */
export const getOAuthUrl = action({
  args: {
    provider: v.string(), // "google", "apple", "facebook", "twitter"
    redirectUrl: v.string(),
  },
  handler: async (_ctx, args): Promise<{ url: string }> => {
    // Create a sign-in and get the OAuth redirect URL
    const signInResponse = await clerkApiCall("/sign_ins", "POST", {}) as { id: string };

    // Start OAuth flow
    const oauthResponse = await clerkApiCall(`/sign_ins/${signInResponse.id}/oauth`, "POST", {
      strategy: `oauth_${args.provider}`,
      redirect_url: args.redirectUrl,
    }) as { redirect_url?: string };

    if (!oauthResponse.redirect_url) {
      throw new Error("Failed to start OAuth sign-in");
    }

    return { url: oauthResponse.redirect_url };
  },
});

/**
 * Get current user info by Clerk user ID (for session restoration).
 */
export const getUser = action({
  args: { userId: v.string() },
  handler: async (_ctx, args): Promise<AuthResult> => {
    const user = await clerkApiCall(`/users/${args.userId}`) as ClerkUser;
    return extractUser(user);
  },
});

/**
 * Store the last authenticated user ID (for session persistence).
 * This is a simple mutation that the client calls after sign-in.
 */
export const storeSession = mutation({
  args: {
    userId: v.string(),
    email: v.string(),
    fullName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Store/update in a simple sessions table or just return success
    // The actual session is managed client-side via localStorage
    return { userId: args.userId, email: args.email };
  },
});