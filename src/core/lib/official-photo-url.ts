import "server-only";

import { getMediaEnvConfig } from "@/core/config/env";
import { MEDIA_CONFIG } from "@/shared/constants/media.const";
import { isAllowedStorageUrl } from "@/shared/utils/validation.util";

export function isOfficialPhotoUrl(value: string): boolean {
  const { cloudName } = getMediaEnvConfig();

  return isAllowedStorageUrl(value, {
    allowedHosts: [MEDIA_CONFIG.OFFICIAL_DOMAIN],
    ...(cloudName !== undefined && { requiredPathPrefix: `/${cloudName}/` }),
  });
}