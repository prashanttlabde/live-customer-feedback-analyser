export type CheckStatus = "pass" | "fail" | "warn";

export type CheckResult = {
  key: string;
  label: string;
  blocking: boolean;
  status: CheckStatus;
  details: Record<string, unknown>;
};

export const pass = (
  key: string,
  label: string,
  blocking: boolean,
  details: Record<string, unknown> = {},
): CheckResult => ({
  key,
  label,
  blocking,
  status: "pass",
  details,
});

export const fail = (
  key: string,
  label: string,
  blocking: boolean,
  details: Record<string, unknown>,
): CheckResult => ({
  key,
  label,
  blocking,
  status: blocking ? "fail" : "warn",
  details,
});
