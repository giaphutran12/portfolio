'use client'

import cn from 'clsx'
import { useRouter } from 'next/navigation'
import type { Product, ProductVariant } from '@/integrations/shopify/types'
import { addItem } from '../actions'
import { useCartContext } from '../cart-context'
import { useCartModal } from '../modal'
import s from './add-to-cart.module.css'

function buttonText(product: Product, variant: ProductVariant | undefined) {
  if (variant) {
    return `ADD TO CART — $${Number(variant.price?.amount).toFixed(2)}`
  }
  return product?.availableForSale ? 'Select a size' : 'Coming Soon'
}

interface AddToCartProps {
  product: Product
  variant?: ProductVariant
  quantity?: number
  className?: string
}

export function AddToCart({
  product,
  variant,
  quantity = 1,
  className,
}: AddToCartProps) {
  const { actions } = useCartContext()
  const { addCartItem } = actions
  const { openCart } = useCartModal()
  const router = useRouter()

  async function formAction() {
    setTimeout(() => {
      addCartItem(variant, product, quantity)
      openCart()
    }, 0)

    await addItem(null, { variantId: variant?.id || '', quantity })
    router.refresh()
  }

  return (
    <form action={formAction} className={className}>
      <button
        type="submit"
        className={cn(s.cta, !variant && s.disable)}
        aria-label="Add to cart"
      >
        {buttonText(product, variant)}
      </button>
    </form>
  )
}
