import type {
  Cart,
  Product,
  ProductVariant,
} from '@/integrations/shopify/types'
import { isEmptyArray } from '@/utils/strings'

type CartLine = Pick<
  Cart['lines'][number],
  'id' | 'quantity' | 'cost' | 'merchandise'
>

export type UpdateType = 'plus' | 'minus' | 'delete'

interface UpdateItemAction {
  type: 'UPDATE_ITEM'
  payload: { merchandiseId: string; updateType: UpdateType }
}

interface AddItemAction {
  type: 'ADD_ITEM'
  payload: { variant: ProductVariant; product: Product; quantity: number }
}

export type CartAction = UpdateItemAction | AddItemAction

export function cartReconciler(
  state: Cart | undefined,
  action: CartAction
): Cart {
  const cart = state || createEmptyCart()

  if (action.type === 'UPDATE_ITEM') return updateItem(cart, action.payload)
  if (action.type === 'ADD_ITEM') return addItem(cart, action.payload)
  return cart
}

function createEmptyCart(): Cart {
  return {
    checkoutUrl: '',
    totalQuantity: 0,
    lines: [],
    cost: {
      subtotalAmount: { amount: '0', currencyCode: 'USD' },
      totalAmount: { amount: '0', currencyCode: 'USD' },
      totalTaxAmount: { amount: '0', currencyCode: 'USD' },
    },
  }
}

function emptied(cart: Cart): Cart {
  return {
    ...cart,
    lines: [],
    totalQuantity: 0,
    cost: {
      ...cart.cost,
      totalAmount: { ...cart.cost.totalAmount, amount: '0' },
    },
  }
}

function updateItem(
  cart: Cart,
  { merchandiseId, updateType }: UpdateItemAction['payload']
): Cart {
  const isTarget = (line: CartLine) => line.merchandise.id === merchandiseId
  const lines =
    updateType === 'delete'
      ? cart.lines.filter((line) => !isTarget(line))
      : cart.lines.map((line) =>
          isTarget(line) ? changeQuantity(line, updateType) : line
        )

  if (isEmptyArray(lines)) return emptied(cart)
  return { ...cart, ...updateCartTotals(lines), lines }
}

function addItem(
  cart: Cart,
  { variant, product, quantity }: AddItemAction['payload']
): Cart {
  const isSame = (line: CartLine) => line.merchandise.id === variant.id
  const existing = cart.lines.find(isSame)
  const added = createOrUpdateCartItem(existing, variant, product, quantity)
  const lines = existing
    ? cart.lines.map((line) => (isSame(line) ? added : line))
    : [...cart.lines, added]

  return { ...cart, ...updateCartTotals(lines), lines }
}

const QUANTITY_STEPS = { minus: -1, plus: 1 }

export const nextQuantity = (
  quantity: number,
  step: keyof typeof QUANTITY_STEPS
) => Math.max(1, quantity + QUANTITY_STEPS[step])

function changeQuantity(line: CartLine, step: 'plus' | 'minus'): CartLine {
  const { totalAmount } = line.cost
  const quantity = nextQuantity(line.quantity, step)
  const unitPrice = (Number(totalAmount.amount) / line.quantity).toString()
  const amount = calculateItemCost(quantity, unitPrice)

  return {
    ...line,
    quantity,
    cost: { ...line.cost, totalAmount: { ...totalAmount, amount } },
  }
}

function createOrUpdateCartItem(
  existingItem: CartLine | undefined,
  variant: ProductVariant,
  product: Product,
  newQuantity: number
): CartLine {
  const quantity = (existingItem?.quantity ?? 0) + newQuantity
  const { amount, currencyCode } = variant.price

  return {
    ...(existingItem?.id && { id: existingItem.id }),
    quantity,
    cost: {
      totalAmount: {
        amount: calculateItemCost(quantity, amount),
        currencyCode,
      },
    },
    merchandise: {
      id: variant.id,
      title: variant.title,
      selectedOptions: variant.selectedOptions,
      product: {
        id: product.id,
        handle: product.handle,
        title: product.title,
        featuredImage: product.featuredImage ?? null,
      },
    },
  }
}

function calculateItemCost(quantity: number, price: string): string {
  return (Number(price) * quantity).toString()
}

function updateCartTotals(lines: CartLine[]): Partial<Cart> {
  const totalQuantity = lines.reduce((sum, item) => sum + item.quantity, 0)
  const totalAmount = lines.reduce(
    (sum, item) => sum + Number(item.cost.totalAmount.amount),
    0
  )
  const currencyCode = lines[0]?.cost.totalAmount.currencyCode ?? 'USD'

  return {
    totalQuantity,
    cost: {
      subtotalAmount: { amount: totalAmount.toString(), currencyCode },
      totalAmount: { amount: totalAmount.toString(), currencyCode },
      totalTaxAmount: { amount: '0', currencyCode },
    },
  }
}
