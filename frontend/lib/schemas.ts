import { z } from "zod";

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES = 5;

const password = z
  .string()
  .min(8, "Use at least 8 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z
  .object({
    fullName: z.string().min(2, "Enter your full name").max(80),
    email: z.string().email("Enter a valid email address"),
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });

export const forgotSchema = z.object({ email: z.string().email("Enter a valid email address") });

export const resetSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });

export const contactSchema = z.object({
  name: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email address"),
  message: z.string().min(10, "Message must be at least 10 characters").max(1000),
});

export const profileSchema = z.object({
  fullName: z.string().min(2, "Enter your full name").max(80),
  email: z.string().email("Enter a valid email address"),
  phone: z.string().regex(/^[0-9+\-\s]{0,16}$/, "Enter a valid phone number").optional(),
});

const today = () => new Date().toISOString().slice(0, 10);

function reportSchema(dateLabel: string, imagesRequired: boolean) {
  return z.object({
    title: z.string().min(3, "Title must be at least 3 characters").max(100),
    category: z.string().min(1, "Select a category"),
    description: z.string().min(10, "Describe the item in at least 10 characters").max(1000),
    brand: z.string().max(60).optional(),
    color: z.string().min(1, "Select a color"),
    features: z.string().max(500).optional(),
    date: z
      .string()
      .min(1, `${dateLabel} is required`)
      .refine((d) => d <= today(), "Date cannot be in the future")
      .refine((d) => d >= "2020-01-01", "Date is too far in the past"),
    location: z.string().min(3, "Enter an approximate location").max(120),
    extra: z.string().max(500).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    images: z
      .array(z.custom<File>((f) => f instanceof File))
      .max(MAX_IMAGES, `You can upload up to ${MAX_IMAGES} images`)
      .refine((a) => !imagesRequired || a.length > 0, "Add at least one image"),
  });
}

export const lostReportSchema = reportSchema("Lost date", false);
export const foundReportSchema = reportSchema("Found date", true);
export type ReportFormValues = z.infer<typeof lostReportSchema>;

export const COLORS = ["Black", "White", "Grey", "Blue", "Red", "Green", "Brown", "Yellow", "Silver", "Other"];
