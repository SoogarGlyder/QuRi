import "server-only";

import { getMediaEnvConfig } from "@/core/config/env";
import { MEDIA_CONFIG } from "@/shared/constants/media.const";
import { isAllowedStorageUrl } from "@/shared/utils/validation.util";

/** Hanya https + host Cloudinary resmi; awalan nama cloud wajib bila CLOUDINARY_CLOUD_NAME diisi. */
export function isOfficialPhotoUrl(value: string): boolean {
  const { cloudName } = getMediaEnvConfig();

  return isAllowedStorageUrl(value, {
    allowedHosts: [MEDIA_CONFIG.OFFICIAL_DOMAIN],
    ...(cloudName !== undefined && { requiredPathPrefix: `/${cloudName}/` }),
  });
}