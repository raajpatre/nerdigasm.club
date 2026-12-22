import { finishSignIn } from '../../../platform/server/auth.mjs';

export function GET(request) {
  return finishSignIn(request);
}
