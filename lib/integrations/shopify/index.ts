import { revalidateTag } from 'next/cache'
import { headers } from 'next/headers'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { cacheSignal } from 'react'
import { fetchWithTimeout } from '@/utils/fetch'
import {
  HIDDEN_PRODUCT_TAG,
  SHOPIFY_GRAPHQL_API_ENDPOINT,
  TAGS,
} from './constants'
import {
  addToCartMutation,
  createCartMutation,
  editCartItemsMutation,
  removeFromCartMutation,
} from './mutations/cart'
import { getCartQuery } from './queries/cart'
import {
  getCollectionProductsQuery,
  getCollectionQuery,
  getCollectionsQuery,
} from './queries/collection'
import { getMenuQuery } from './queries/menu'
import { getPageQuery, getPagesQuery } from './queries/page'
import {
  getProductQuery,
  getProductRecommendationsQuery,
  getProductsQuery,
} from './queries/product'
import type {
  Cart,
  CartLineInput,
  Collection,
  EdgeNode,
  Image,
  Product,
  ProductVariant,
  ShopifyCart,
  ShopifyFetchOptions,
  ShopifyImage,
  ShopifyProduct,
  ShopifyResponse,
} from './types'

const endpoint = `${process.env.SHOPIFY_STORE_DOMAIN || ''}${SHOPIFY_GRAPHQL_API_ENDPOINT}`
const key = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN || ''
const domain = process.env.SHOPIFY_STORE_DOMAIN || ''

function describeFailure(cause: unknown, query: string) {
  if (cause instanceof Error && cause.name === 'AbortError') {
    console.log('Shopify request aborted (cache expired or timeout)')
  }

  const reason = cause instanceof Error ? cause.message : 'Unknown error'
  const error = new Error(`Shopify fetch failed: ${reason}`)
  error.cause = { originalError: cause, query }
  return error
}

function sendQuery({
  cache = 'force-cache',
  headers: customHeaders,
  query,
  tags,
  variables,
}: ShopifyFetchOptions) {
  const signal = cacheSignal()

  return fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': key,
      ...customHeaders,
    },
    body: JSON.stringify({
      ...(query && { query }),
      ...(variables && { variables }),
    }),
    cache,
    timeout: 10000,
    ...(signal && { signal: signal as AbortSignal }),
    ...(tags && { next: { tags } }),
  })
}

export async function shopifyFetch<T = Record<string, unknown>>(
  options: ShopifyFetchOptions
): Promise<ShopifyResponse<T>> {
  try {
    const response = await sendQuery(options)
    const body = (await response.json()) as ShopifyResponse<T>['body']
    if (body.errors) {
      throw new Error(body.errors[0]?.message ?? 'Unknown Shopify API error')
    }

    return { status: response.status, body }
  } catch (error) {
    throw describeFailure(error, options.query)
  }
}

const nodesOf = <T>({ edges }: EdgeNode<T>): T[] =>
  edges.map((edge) => edge?.node)

const reshapeCart = (cart: ShopifyCart): Cart => ({
  ...cart,
  cost: {
    ...cart.cost,
    totalTaxAmount: cart.cost?.totalTaxAmount || {
      amount: '0.0',
      currencyCode: 'USD',
    },
  },
  lines: nodesOf(cart.lines) as Cart['lines'],
})

const reshapeCollection = (
  collection: Collection | null
): Collection | undefined =>
  collection
    ? { ...collection, path: `/search/${collection.handle}` }
    : undefined

const reshapeCollections = (collections: (Collection | null)[]) =>
  collections.flatMap((collection) => reshapeCollection(collection) ?? [])

const fileNameOf = (url: string) => url.match(/.*\/(.*)\..*/)?.[1] || 'product'

const reshapeImages = (
  images: EdgeNode<ShopifyImage>,
  productTitle: string
): Image[] =>
  nodesOf(images).map((image) => ({
    ...image,
    altText: image.altText || `${productTitle} - ${fileNameOf(image.url)}`,
  }))

const reshapeProduct = ({
  images,
  variants,
  ...rest
}: ShopifyProduct): Product => ({
  ...rest,
  images: reshapeImages(images, rest.title),
  variants: nodesOf(variants) as ProductVariant[],
})

const isListed = (product: ShopifyProduct | null): product is ShopifyProduct =>
  !!product && !product.tags.includes(HIDDEN_PRODUCT_TAG)

const reshapeProducts = (products: (ShopifyProduct | null)[]): Product[] =>
  products.filter(isListed).map(reshapeProduct)

async function changeCart<Change extends string>(
  change: Change,
  query: string,
  variables?: Record<string, unknown>
): Promise<Cart> {
  const { body } = await shopifyFetch<Record<Change, { cart: ShopifyCart }>>({
    query,
    ...(variables && { variables }),
    cache: 'no-store',
  })
  return reshapeCart(body.data[change].cart)
}

export async function createCart(): Promise<Cart> {
  return changeCart('cartCreate', createCartMutation)
}

export async function addToCart(
  cartId: string,
  lines: CartLineInput[] = []
): Promise<Cart> {
  return changeCart('cartLinesAdd', addToCartMutation, { cartId, lines })
}

export async function removeFromCart(
  cartId: string,
  lineIds: string[] = []
): Promise<Cart> {
  return changeCart('cartLinesRemove', removeFromCartMutation, {
    cartId,
    lineIds,
  })
}

interface CartLineUpdateInput {
  id: string
  merchandiseId: string
  quantity: number
}

export async function updateCart(
  cartId: string,
  lines: CartLineUpdateInput[] = []
): Promise<Cart> {
  return changeCart('cartLinesUpdate', editCartItemsMutation, { cartId, lines })
}

export async function getCart(cartId: string): Promise<Cart | undefined> {
  const { body } = await shopifyFetch<{ cart: ShopifyCart | null }>({
    query: getCartQuery,
    variables: { cartId },
    tags: [TAGS.cart],
    cache: 'no-store',
  })
  return body.data.cart ? reshapeCart(body.data.cart) : undefined
}

export async function getCollection(
  handle: string
): Promise<Collection | undefined> {
  const { body } = await shopifyFetch<{ collection: Collection | null }>({
    query: getCollectionQuery,
    tags: [TAGS.collections],
    variables: { handle },
  })
  return reshapeCollection(body.data.collection)
}

interface GetCollectionProductsOptions {
  collection: string
  reverse?: boolean
  sortKey?: string
}

export async function getCollectionProducts({
  collection,
  reverse,
  sortKey,
}: GetCollectionProductsOptions): Promise<Product[]> {
  const { body } = await shopifyFetch<{
    collection: { products: EdgeNode<ShopifyProduct> } | null
  }>({
    query: getCollectionProductsQuery,
    tags: [TAGS.collections, TAGS.products],
    cache: 'no-store',
    variables: {
      handle: collection,
      reverse,
      sortKey: sortKey === 'CREATED_AT' ? 'CREATED' : sortKey,
    },
  })
  if (!body.data.collection) {
    console.log(`No collection found for \`${collection}\``)
    return []
  }

  return reshapeProducts(nodesOf(body.data.collection.products))
}

const everyProduct = (): Collection => ({
  handle: '',
  title: 'All',
  description: 'All products',
  seo: { title: 'All', description: 'All products' },
  path: '/search',
  updatedAt: new Date().toISOString(),
})

export async function getCollections(): Promise<Collection[]> {
  const { body } = await shopifyFetch<{ collections: EdgeNode<Collection> }>({
    query: getCollectionsQuery,
    tags: [TAGS.collections],
  })
  const collections = reshapeCollections(nodesOf(body.data.collections))
  return [
    everyProduct(),
    ...collections.filter(({ handle }) => !handle.startsWith('hidden')),
  ]
}

interface MenuItem {
  title: string
  path: string
}

const pathOf = (url: string) =>
  url
    .replace(domain, '')
    .replace('/collections', '/search')
    .replace('/pages', '')

export async function getMenu(handle: string): Promise<MenuItem[]> {
  const { body } = await shopifyFetch<{
    menu: { items: Array<{ title: string; url: string }> } | null
  }>({
    query: getMenuQuery,
    tags: [TAGS.collections],
    variables: { handle },
  })
  const items = body.data.menu?.items ?? []
  return items.map(({ title, url }) => ({ title, path: pathOf(url) }))
}

export async function getPage(handle: string): Promise<unknown> {
  const { body } = await shopifyFetch<{ pageByHandle: unknown }>({
    query: getPageQuery,
    variables: { handle },
  })
  return body.data.pageByHandle
}

export async function getPages(): Promise<unknown[]> {
  const { body } = await shopifyFetch<{ pages: EdgeNode<unknown> }>({
    query: getPagesQuery,
  })
  return nodesOf(body.data.pages)
}

export async function getProduct({
  handle,
  id,
}: { handle: string; id?: string } | { id: string; handle?: string }): Promise<
  Product | undefined
> {
  const { body } = await shopifyFetch<{ product: ShopifyProduct | null }>({
    query: getProductQuery,
    tags: [TAGS.products],
    cache: 'no-store',
    variables: { handle, id },
  })
  return body.data.product ? reshapeProduct(body.data.product) : undefined
}

export async function getProductRecommendations(
  productId: string
): Promise<Product[]> {
  const { body } = await shopifyFetch<{
    productRecommendations: ShopifyProduct[]
  }>({
    query: getProductRecommendationsQuery,
    tags: [TAGS.products],
    variables: { productId },
  })
  return reshapeProducts(body.data.productRecommendations)
}

interface GetProductsOptions {
  query?: string
  reverse?: boolean
  sortKey?: string
}

export async function getProducts({
  query,
  reverse,
  sortKey,
}: GetProductsOptions): Promise<Product[]> {
  const { body } = await shopifyFetch<{ products: EdgeNode<ShopifyProduct> }>({
    query: getProductsQuery,
    tags: [TAGS.products],
    variables: { query, reverse, sortKey },
  })
  return reshapeProducts(nodesOf(body.data.products))
}

const WEBHOOK_TAGS = new Map<string | null, string>([
  ['collections/create', TAGS.collections],
  ['collections/delete', TAGS.collections],
  ['collections/update', TAGS.collections],
  ['products/create', TAGS.products],
  ['products/delete', TAGS.products],
  ['products/update', TAGS.products],
])

export async function revalidate(req: NextRequest): Promise<NextResponse> {
  const caller = await headers()
  const secret = req.nextUrl.searchParams.get('secret')
  if (!secret || secret !== process.env.SHOPIFY_REVALIDATION_SECRET) {
    console.error('Invalid revalidation secret.')
    return NextResponse.json({ status: 200 })
  }

  const tag = WEBHOOK_TAGS.get(caller.get('x-shopify-topic'))
  if (!tag) return NextResponse.json({ status: 200 })

  revalidateTag(tag, {})
  return NextResponse.json({ status: 200, revalidated: true, now: Date.now() })
}
