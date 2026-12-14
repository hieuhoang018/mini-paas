import { AppError } from "./app-error.js";

/** A webhook without a valid X-Hub-Signature-256 for its body. Nothing about it is stored. */
export class WebhookSignatureError extends AppError {
  constructor() {
    super(401, "INVALID_SIGNATURE", "Webhook signature is missing or doesn't match the body");
  }
}
