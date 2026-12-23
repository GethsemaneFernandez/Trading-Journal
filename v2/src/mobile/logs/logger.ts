export const logger = {
  info(message: string): void {
    console.info(`[mobile] ${message}`);
  },
  warn(message: string): void {
    console.warn(`[mobile] ${message}`);
  },
  error(message: string): void {
    console.error(`[mobile] ${message}`);
  },
};
