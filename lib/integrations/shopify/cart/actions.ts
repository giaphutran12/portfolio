'use server'

import { revalidateTag } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { z } from 'zod'
import { rateLimitCaller, rateLimiters } from '@/lib/utils/rate-limit'
import { TAGS } from '../constants'
import {
  addToCart,
  createCart,
  getCart,
  removeFromCart,
  updateCart,
} from '../index'
import type { AddItemPayload, Cart } from '../types'

const addItemSchema = z.object({
  variantId: z.string().min(1, { error: 'Product variant ID is required' }),
  quantity: z.number().int().min(1).max(99).optional().default(1),
})

const updateQuantitySchema = z.object({
  merchandiseId: z.string().min(1, { error: 'Merchandise ID is required' }),
  quantity: z.number().int().min(0).max(99),
})

const TOO_MANY_REQUESTS = 'Too many requests. Please try again later.'

const CART_COOKIE_SECONDS = 60 * 60 * 24 * 30

async function readCartId() {
  const jar = await cookies()
  return jar.get('cartId')?.value
}

async function startCart() {
  const { id = '' } = await createCart()
  const jar = await cookies()
  jar.set('cartId', id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: CART_COOKIE_SECONDS,
  })
  return id
}

async function isRateLimited(action: string) {
  const caller = await headers()
  return !rateLimitCaller(action, caller, rateLimiters.standard).success
}

async function changeLine(
  cartId: string,
  merchandiseId: string,
  change: (lineId: string) => Promise<Cart>
) {
  const cart = await getCart(cartId)
  if (!cart) return 'Error fetching cart'

  const line = cart.lines.find(
    ({ merchandise }) => merchandise.id === merchandiseId
  )
  if (!line?.id) return 'Item not found in cart'

  await change(line.id)
  revalidateTag(TAGS.cart, {})
  return undefined
}

export async function removeItem(
  _prevState: unknown,
  merchandiseId: string
): Promise<string | undefined> {
  const cartId = await readCartId()
  if (!cartId) return 'Missing cart ID'
  if (await isRateLimited('cart-remove')) return TOO_MANY_REQUESTS
  if (!merchandiseId) return 'Merchandise ID is required'

  try {
    return await changeLine(cartId, merchandiseId, (lineId) =>
      removeFromCart(cartId, [lineId])
    )
  } catch {
    return 'Error removing item from cart'
  }
}

export async function addItem(
  _prevState: unknown,
  { variantId, quantity = 1 }: AddItemPayload
): Promise<string> {
  const cartId = (await readCartId()) || (await startCart())
  if (await isRateLimited('cart-add')) return TOO_MANY_REQUESTS

  const { data, error } = addItemSchema.safeParse({ variantId, quantity })
  if (error) return error.issues[0]?.message ?? 'Invalid input'

  try {
    await addToCart(cartId, [
      { merchandiseId: data.variantId, quantity: data.quantity },
    ])
    revalidateTag(TAGS.cart, {})
    return 'success'
  } catch {
    return 'Error adding item to cart'
  }
}

export async function updateItemQuantity(
  _prevState: unknown,
  payload: { merchandiseId: string; quantity: number } = {
    merchandiseId: '',
    quantity: 0,
  }
): Promise<string | undefined> {
  const cartId = await readCartId()
  if (!cartId) return 'Missing cart ID'
  if (await isRateLimited('cart-update')) return TOO_MANY_REQUESTS

  const { data, error } = updateQuantitySchema.safeParse(payload)
  if (error) return error.issues[0]?.message ?? 'Invalid input'

  try {
    return await changeLine(cartId, data.merchandiseId, (id) =>
      updateCart(cartId, [{ id, ...data }])
    )
  } catch {
    return 'Error updating item quantity'
  }
}

export async function fetchCart(): Promise<Cart | undefined> {
  const cartId = await readCartId()
  return cartId ? getCart(cartId) : undefined
}
