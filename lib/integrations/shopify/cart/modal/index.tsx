'use client'

import cn from 'clsx'
import { useRouter } from 'next/navigation'
import type { KeyboardEvent, ReactNode } from 'react'
import { createContext, useContext, useState } from 'react'
import { Image } from '@/components/ui/image'
import { Link } from '@/components/ui/link'
import type { Cart } from '@/integrations/shopify/types'
import { removeItem, updateItemQuantity } from '../actions'
import { useCartContext } from '../cart-context'
import { nextQuantity } from '../optimistic-utils'
import s from './modal.module.css'

interface ModalContextType {
  isOpen: boolean
  openCart: () => void
  closeCart: () => void
}

const ModalContext = createContext<ModalContextType>({
  isOpen: false,
  openCart: () => {},
  closeCart: () => {},
})

export function useCartModal(): ModalContextType {
  return useContext(ModalContext)
}

const priceOf = (amount: string | undefined) => Number(amount).toFixed(2)

interface CartFormProps {
  formAction: () => void
  className?: string
  children: ReactNode
}

function CartForm({ formAction, className, children }: CartFormProps) {
  return (
    <form action={formAction} className={className}>
      <button type="submit" className="p1" aria-label="Remove cart item">
        {children}
      </button>
    </form>
  )
}

interface QuantityProps {
  className?: string
  payload: { merchandiseId: string; quantity: number }
}

function Quantity({ className, payload }: QuantityProps) {
  const { updateCartItem } = useCartContext().actions
  const router = useRouter()

  async function changeQuantity(step: 'minus' | 'plus') {
    updateCartItem(payload.merchandiseId, step)
    await updateItemQuantity(null, {
      ...payload,
      quantity: nextQuantity(payload.quantity, step),
    })
    router.refresh()
  }

  return (
    <div className={className}>
      <CartForm formAction={() => changeQuantity('minus')}>-</CartForm>
      <span>{payload.quantity}</span>
      <CartForm formAction={() => changeQuantity('plus')}>+</CartForm>
    </div>
  )
}

interface RemoveButtonProps {
  merchandiseId: string
  className?: string
}

function RemoveButton({ merchandiseId, className = '' }: RemoveButtonProps) {
  const { updateCartItem } = useCartContext().actions
  const router = useRouter()

  async function remove() {
    updateCartItem(merchandiseId, 'delete')
    await removeItem(null, merchandiseId)
    router.refresh()
  }

  return (
    <CartForm formAction={remove} className={className}>
      remove
    </CartForm>
  )
}

function CartLine({ merchandise, cost, quantity }: Cart['lines'][number]) {
  const image = merchandise?.product?.featuredImage
  const merchandiseId = merchandise?.id ?? ''

  return (
    <div className={s.line}>
      <div className={s.media}>
        <Image
          src={image?.url || ''}
          alt={image?.altText ?? ''}
          {...(image?.width && { width: image.width })}
          {...(image?.height && { height: image.height })}
        />
      </div>

      <div className={s.info}>
        <div className={s.details}>
          <p className={s.title}>{merchandise?.product?.title}</p>
          <p className={s.size}>
            SIZE: {merchandise?.selectedOptions?.[0]?.value}
          </p>
        </div>
      </div>

      <RemoveButton merchandiseId={merchandiseId} className={s.remove ?? ''} />
      <Quantity
        className={s.quantity ?? ''}
        payload={{ merchandiseId, quantity }}
      />
      <p className={s.price}>$ {priceOf(cost?.totalAmount?.amount)}</p>
    </div>
  )
}

function Checkout({ cost, checkoutUrl }: Pick<Cart, 'cost' | 'checkoutUrl'>) {
  return (
    <div className={s.checkout}>
      <div className={s.top}>
        <p>sub total</p>
        <p>$ {priceOf(cost?.subtotalAmount?.amount)}</p>
      </div>
      {checkoutUrl && (
        <Link className={s.action} href={checkoutUrl}>
          <span> checkout</span>
        </Link>
      )}
    </div>
  )
}

function CartContents({ cart }: { cart: Cart | undefined }) {
  if (!cart || cart.lines.length === 0) {
    return <p className={s.heading}>your cart is empty</p>
  }

  return (
    <>
      <p className={s.heading}>your cart</p>
      <div className={s.lines} data-lenis-prevent>
        {cart.lines.map((line) => (
          <CartLine key={line.id} {...line} />
        ))}
      </div>
      <Checkout cost={cart.cost} checkoutUrl={cart.checkoutUrl} />
    </>
  )
}

interface CartModalProps {
  children: ReactNode
}

export function CartModal({ children }: CartModalProps) {
  const [isOpen, setIsOpen] = useState(false)
  const { cart } = useCartContext().state
  const openCart = () => setIsOpen(true)
  const closeCart = () => setIsOpen(false)

  function handleKeyDown({ key }: KeyboardEvent) {
    if (key === 'Enter' || key === ' ') closeCart()
  }

  return (
    <ModalContext.Provider value={{ isOpen, openCart, closeCart }}>
      {children}
      <div className={cn(s.modal, isOpen && s.open)}>
        <button
          className={s['catch-click']}
          onClick={closeCart}
          onKeyDown={handleKeyDown}
          type="button"
        >
          <span className="sr-only">Close cart</span>
        </button>
        <div className={s.inner}>
          <button
            type="button"
            className={cn('link', s.close)}
            onClick={closeCart}
          >
            close
          </button>
          <CartContents cart={cart} />
        </div>
      </div>
    </ModalContext.Provider>
  )
}
