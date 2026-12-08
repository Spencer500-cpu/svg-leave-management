import { z } from "zod";

export const leaveCategories = ["ANNUAL", "SICK", "SPECIAL", "MATERNITY", "UNPAID", "STUDY", "OTHER"] as const;
export const roleValues = ["EMPLOYEE", "HOD", "HR", "EXECUTIVE_CHAIRPERSON"] as const;

const date = z.iso.date();
export const applicationInput = z.object({
  leaveCategory: z.enum(leaveCategories),
  hodUserId: z.uuid().optional(),
  startDate: date,
  endDate: date,
  resumptionDate: date,
  daysRequested: z.coerce.number().positive().max(366),
  reason: z.string().trim().max(4000).default(""),
  contactAddress: z.string().trim().max(1000).default(""),
  contactNumber: z.string().trim().max(100).default(""),
  employeeDeclaration: z.literal(true),
}).refine((value) => value.startDate <= value.endDate && value.endDate < value.resumptionDate, {
  message: "Dates must be ordered: from, to, then resumption.",
}).refine((value) => !["UNPAID", "OTHER"].includes(value.leaveCategory) || value.reason.length > 0, {
  message: "A reason is required for unpaid and other leave.",
});

export const loginInput = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
  role: z.enum(roleValues),
});
export const demoLoginInput = z.object({
  role: z.enum(roleValues),
});

export const passwordChangeInput = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(12).max(200),
});

export const applicationActionInput = z.object({
  action: z.enum(["RECOMMEND", "NOT_RECOMMEND", "HR_APPROVE", "HR_DECLINE", "FORWARD_EXECUTIVE", "EXECUTIVE_APPROVE", "EXECUTIVE_DECLINE", "RECORD_IN_BELINA"]),
  comments: z.string().trim().max(4000).default(""),
  belinaReference: z.string().trim().max(200).optional(),
}).refine((value) => !["NOT_RECOMMEND", "HR_DECLINE", "EXECUTIVE_DECLINE"].includes(value.action) || value.comments.length > 0, {
  message: "Comments are required when declining or not recommending.",
}).refine((value) => value.action !== "RECORD_IN_BELINA" || Boolean(value.belinaReference), {
  message: "Enter the Belina record/reference before recording the application.",
});

export const newUserInput = z.object({
  employeeNo: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(200),
  email: z.email().max(254),
  role: z.enum(roleValues),
  employeeCategory: z.enum(["NON_EXECUTIVE", "EXECUTIVE_MANAGEMENT"]),
  departmentName: z.string().trim().max(200).default(""),
  jobTitle: z.string().trim().max(200).default(""),
  contactNumber: z.string().trim().max(100).default(""),
});

export const balanceInput = z.object({
  userId: z.uuid(),
  leaveCategory: z.enum(leaveCategories),
  leaveYear: z.coerce.number().int().min(2000).max(2200),
  balanceDays: z.coerce.number().min(0).max(9999),
});
