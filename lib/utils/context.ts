export interface StandardContext<S, A, M = object> {
  state: S
  actions: A
  meta?: M
}
