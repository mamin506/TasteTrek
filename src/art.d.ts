// The SVG paths under public/art, listed by the `art` plugin in vite.config.ts.
declare module 'virtual:art' {
  const paths: readonly string[]
  export default paths
}
