/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ref, nextTick } from "vue";
import { mount, flushPromises } from "@vue/test-utils";

const mocks = vi.hoisted(() => ({
  setOrgCurrency: vi.fn(),
  signOut: vi.fn(),
  seedPreferencesForNewMembership: vi.fn().mockResolvedValue(undefined),
  createOrg: vi.fn(),
  invitePartner: vi.fn(),
}));

vi.mock("~/composables/useCurrency", () => {
  const orgCurrency = ref("USD");
  return {
    useCurrency: () => ({
      currencies: ["USD", "AUD", "GBP"],
      currencyMeta: {
        USD: { name: "US Dollar" },
        AUD: { name: "Australian Dollar" },
        GBP: { name: "British Pound" },
      },
      orgCurrency,
      setOrgCurrency: mocks.setOrgCurrency,
    }),
    detectCurrencyFromLocale: () => "AUD",
  };
});

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({ signOut: mocks.signOut }),
}));

vi.mock("~/composables/useSeedPreferences", () => ({
  useSeedPreferences: () => ({
    seedPreferencesForNewMembership: mocks.seedPreferencesForNewMembership,
  }),
}));

vi.mock("~/composables/useOrgs", () => ({
  useOrgs: () => ({
    createOrg: mocks.createOrg,
    invitePartner: mocks.invitePartner,
  }),
}));

async function mountOnboarding() {
  const Onboard = (await import("../../app/pages/onboard.vue")).default;
  return mount(Onboard, { global: { stubs: { Icon: true } } });
}

function setInput(wrapper: ReturnType<typeof mount>, selector: string, value: string) {
  const input = wrapper.find(selector).element as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function setSelect(wrapper: ReturnType<typeof mount>, selector: string, value: string) {
  const select = wrapper.find(selector).element as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function selectRadio(wrapper: ReturnType<typeof mount>, value: string) {
  const input = wrapper.find(`input[type="radio"][value="${value}"]`)
    .element as HTMLInputElement;
  input.checked = true;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function toggleCheckbox(wrapper: ReturnType<typeof mount>, selector: string) {
  const input = wrapper.find(selector).element as HTMLInputElement;
  input.checked = !input.checked;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function submitForm(wrapper: ReturnType<typeof mount>) {
  wrapper.find("form").element.dispatchEvent(
    new Event("submit", { bubbles: true, cancelable: true }),
  );
  await nextTick();
}

describe("onboarding workflow", () => {
  let originalLocationDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createOrg.mockResolvedValue({ orgId: "dev-org" });
    mocks.invitePartner.mockResolvedValue({ token: "token-1" });
    originalLocationDescriptor = Object.getOwnPropertyDescriptor(window, "location");
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { href: "" },
    });
  });

  afterEach(() => {
    if (originalLocationDescriptor) {
      Object.defineProperty(window, "location", originalLocationDescriptor);
    }
  });

  it("renders accessible group type radio cards and validates step 1", async () => {
    const wrapper = await mountOnboarding();
    const radios = wrapper.findAll('input[type="radio"][name="household-type"]');
    expect(radios).toHaveLength(6);
    expect((wrapper.find('input[value="couples"]').element as HTMLInputElement).checked).toBe(true);
    expect(wrapper.find(".household-type-grid").attributes("role")).toBe("radiogroup");
    expect(wrapper.text()).toContain("Suggested for your browser: AUD");

    selectRadio(wrapper, "flatmates");
    await nextTick();
    expect(wrapper.find(".household-type-card.is-selected").text()).toContain("Flatmates");
    expect(wrapper.text()).toContain("Step 1 of 2");

    await submitForm(wrapper);
    expect(wrapper.text()).toContain("Please enter a group name.");
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    setInput(wrapper, "#household-name", "Our Home");
    await submitForm(wrapper);
    expect(wrapper.text()).toContain("Step 2 of 2");
  });

  it("validates invite email, submits household, seeds preferences and applies currency", async () => {
    const wrapper = await mountOnboarding();
    setInput(wrapper, "#household-name", "Our Home");
    selectRadio(wrapper, "family");
    await nextTick();
    setInput(wrapper, "#household-desc", "Shared family costs");
    setSelect(wrapper, "#household-currency", "GBP");
    await nextTick();
    await submitForm(wrapper);

    setInput(wrapper, "#partner-email", "not-an-email");
    await submitForm(wrapper);
    expect(wrapper.find('[role="alert"]').text()).toContain(
      "Please enter a valid email address or skip for now.",
    );
    setInput(wrapper, "#partner-email", "partner@example.com");
    await nextTick();
    await submitForm(wrapper);
    await flushPromises();

    expect(mocks.createOrg).toHaveBeenCalledWith({
      name: "Our Home",
      baseCurrency: "GBP",
      householdType: "family",
      householdDescription: "Shared family costs",
    });
    expect(mocks.invitePartner).toHaveBeenCalledWith({
      email: "partner@example.com",
      orgId: "dev-org",
      orgName: "Our Home",
    });
    expect(mocks.seedPreferencesForNewMembership).toHaveBeenCalledWith("dev-org");
    expect(mocks.setOrgCurrency).toHaveBeenCalledWith("GBP");
    expect(window.location.href).toBe("/");
  });

  it("surfaces invite failures and allows skipping to continue", async () => {
    mocks.invitePartner.mockRejectedValueOnce(new Error("Email service unavailable"));
    const wrapper = await mountOnboarding();
    setInput(wrapper, "#household-name", "Our Home");
    await submitForm(wrapper);
    setInput(wrapper, "#partner-email", "partner@example.com");
    await nextTick();
    await submitForm(wrapper);
    await flushPromises();

    expect(wrapper.find(".warning-message").text()).toContain("Email service unavailable");
    expect(wrapper.find(".onboard-btn").text()).toBe("Retry Invite");
    expect(window.location.href).toBe("");
    expect(mocks.seedPreferencesForNewMembership).not.toHaveBeenCalled();

    toggleCheckbox(wrapper, ".onboard-skip input");
    await nextTick();
    expect(wrapper.find(".onboard-btn").text()).toBe("Continue to dashboard");
    await submitForm(wrapper);
    await flushPromises();
    expect(mocks.createOrg).toHaveBeenCalledTimes(2);
    expect(mocks.setOrgCurrency).toHaveBeenCalledWith("USD");
    expect(window.location.href).toBe("/");
  });
});
