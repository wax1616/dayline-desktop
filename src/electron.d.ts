interface Window {
  desktop?: {
    setAlwaysOnTop(value: boolean): Promise<void>
    minimize(): void
    close(): void
  }
}
