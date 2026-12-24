import productFragment from '../fragments/product'

export const getProductQuery = `
query getProduct($handle: String, $id: ID) {
  product(handle: $handle, id: $id) {
    ...product
  }
}
  ${productFragment}
`

export const getProductsQuery = `
  query getProducts(
    $sortKey: ProductSortKeys
    $reverse: Boolean
    $query: String
  ) {
    products(sortKey: $sortKey, reverse: $reverse, query: $query, first: 100) {
      edges {
        node {
          ...product
        }
      }
    }
  }
  ${productFragment}
`

export const getProductRecommendationsQuery = `
  query getProductRecommendations($productId: ID!) {
    productRecommendations(productId: $productId) {
      ...product
    }
  }
  ${productFragment}
`
