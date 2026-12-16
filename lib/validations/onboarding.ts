import * as zod from "zod";
import { isWithinAvadiBounds } from "@/lib/coordinates";

export const stepPersonalSchema = zod.object({
  name: zod
    .string()
    .min(3, { message: "Name must be at least 3 characters long" })
    .max(50, { message: "Name cannot exceed 50 characters" }),
  gender: zod.enum(["Male", "Female", "Other"], {
    error: () => ({ message: "Please select your gender" }),
  }),
  password: zod
    .string()
    .min(6, { message: "Password must be at least 6 characters long" }),
  dob: zod
    .string()
    .min(1, { message: "Date of birth is required" })
    .refine((date) => new Date(date) <= new Date(), {
      message: "Date of birth cannot be in the future",
    }),
  bloodGroup: zod
    .string()
    .refine((v) => ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].includes(v), {
      message: "Please select your blood group",
    }),
});

export const stepContactSchema = zod.object({
  phone: zod.string().trim().regex(/^[6-9]\d{9}$/, {
    message: "Enter a valid 10-digit Indian mobile number",
  }),
  email: zod.string().trim().pipe(zod.email({ message: "Enter a valid email address" })),
});

export const stepOtpSchema = zod.object({
  email: zod.string().trim().pipe(zod.email({ message: "Enter a valid email address" })),
  otp: zod
    .string()
    .trim()
    .regex(/^\d{4}$/, { message: "Please enter the complete 4-digit code" }),
});

export const stepWardSchema = zod.object({
  wardNumber: zod
    .number()
    .int()
    .min(1, { message: "Could not resolve a valid Avadi ward (1-48)" })
    .max(48, { message: "Could not resolve a valid Avadi ward (1-48)" }),
  streetName: zod
    .string()
    .trim()
    .min(2, { message: "Street or locality name is required" })
    .max(191, { message: "Street name is too long" }),
  address: zod
    .string()
    .trim()
    .min(3, { message: "Selected location address is required" })
    .max(500, { message: "Selected address is too long" }),
  latitude: zod
    .number()
    .refine(
      (lat) => Number.isFinite(lat) && lat >= -90 && lat <= 90,
      { message: "Latitude must be between -90 and 90" },
    ),
  longitude: zod
    .number()
    .refine(
      (lng) => Number.isFinite(lng) && lng >= -180 && lng <= 180,
      { message: "Longitude must be between -180 and 180" },
    ),
}).refine((val) => isWithinAvadiBounds(val.latitude, val.longitude), {
  message: "Selected coordinates must be within Avadi Corporation limits",
  path: ["latitude"],
});

// Master schema combining all screens + notification preference for the final database save
export const completeOnboardingSchema = stepPersonalSchema
  .merge(stepContactSchema)
  .merge(stepWardSchema)
  .extend({
    notification_enabled: zod.boolean().default(false),
  });

export type CompleteOnboardingPayload = zod.infer<
  typeof completeOnboardingSchema
>;
