import { z } from 'zod';

export const createSessionSchema = z.object({
  orderType: z.enum(['dine_in', 'takeaway'], {
    errorMap: () => ({ message: 'Order type must be dine_in or takeaway' }),
  }),
  tableNumber: z.string().trim().optional(),
});

export const addToCartSchema = z.object({
  itemId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid item ID'),
  quantity: z.number().int().min(1, 'Quantity must be at least 1'),
  customisations: z.array(z.string()).optional(),
  spiceLevel: z.number().min(0).max(5).optional(),
  specialInstructions: z.string().max(300).optional(),
});

export const createOrderSchema = z.object({
  mobileNumber: z
    .string()
    .trim()
    .min(10, 'Mobile number must be at least 10 digits')
    .max(15, 'Mobile number cannot exceed 15 digits')
    .regex(/^\+?[\d\s-]+$/, 'Invalid mobile number format'),
  email: z.string().trim().email('Invalid email address').optional().nullable(),
  receiptPreference: z
    .enum(['print', 'email', 'qr', 'none'])
    .optional()
    .default('none'),
});

export const createPaymentSchema = z.object({
  orderId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid order ID'),
});

export const menuItemSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200).optional(),
  categoryId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid category ID')
    .optional(),
  description: z.string().trim().max(1000).optional(),
  price: z.number().min(0, 'Price cannot be negative').optional(),
  discountPrice: z.number().min(0).nullable().optional(),
  image: z.string().nullable().optional(),
  foodType: z.enum(['veg', 'non-veg', 'vegan']).optional(),
  spiceLevel: z.number().min(0).max(5).optional(),
  ingredients: z.array(z.string()).optional(),
  allergens: z.array(z.string()).optional(),
  preparationTime: z.number().int().min(1).optional(),
  isAvailable: z.boolean().optional(),
  isActive: z.boolean().optional(),
  stockStatus: z.enum(['in_stock', 'low_stock', 'out_of_stock']).optional(),
  tags: z.array(z.string()).optional(),
  customisationOptions: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        options: z.array(z.string()).min(1),
        price: z.number().min(0).optional(),
      })
    )
    .optional(),
  recommendedItemIds: z
    .array(z.string().regex(/^[0-9a-fA-F]{24}$/))
    .optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});
