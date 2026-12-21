declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>
  export default classes
}

declare module '*.png' {
  const dataUrl: string
  export default dataUrl
}
