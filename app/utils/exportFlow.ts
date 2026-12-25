export interface ExportAccessState {
  isSignedIn: boolean;
  emailVerified: boolean;
}

export function getExportAccessError(state: ExportAccessState): string | null {
  if (!state.isSignedIn || !state.emailVerified) {
    return "Please verify your email address to export data.";
  }
  return null;
}

export async function requestExportCode(options: ExportAccessState & {
  request: () => Promise<unknown>;
}): Promise<void> {
  const error = getExportAccessError(options);
  if (error) throw new Error(error);
  await options.request();
}

export async function verifyExportCode(options: ExportAccessState & {
  code: string;
  verify: (code: string) => Promise<unknown>;
}): Promise<void> {
  const error = getExportAccessError(options);
  if (error) throw new Error(error);
  const code = options.code.trim();
  if (!code) throw new Error("Please enter the verification code.");
  await options.verify(code);
}

export async function fetchExportData<T>(options: ExportAccessState & {
  unlocked: boolean;
  exportData: () => Promise<T>;
}): Promise<T> {
  if (!options.unlocked) {
    throw new Error("Please verify your email to unlock exports.");
  }
  const error = getExportAccessError(options);
  if (error) throw new Error(error);
  return await options.exportData();
}
