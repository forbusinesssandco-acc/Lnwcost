/** Desktop shell — LINE + PromptPay; values are public */
export const support = {
  promptPayQrSrc: "/support/developer-promptpay-qr.jpg",
  lineQrSrc: "/support/line-contact-qr.jpg",
  lineUrl: process.env.NEXT_PUBLIC_SUPPORT_LINE_URL?.trim() ?? "",
  lineId: process.env.NEXT_PUBLIC_SUPPORT_LINE_ID?.trim() || "chachshawan",
};