import axiosClient from "@/config/axios";
import type { ApiResponse } from "@/types/api";

import type { BackgroundAsset } from "@/features/backgrounds/stores/background-store";

export type BackgroundUploadUrl = {
  uploadUrl: string;
  uploadAttemptId: string;
  expiresAt: string;
};

export type BackgroundCompletion = {
  asset: Omit<BackgroundAsset, "createdAt" | "updatedAt"> & {
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
  };
  previewUrl: string;
  expiresAt: string;
};

export type BackgroundReadUrl = {
  url: string;
  expiresAt: string;
};

export type BackgroundDeleteResponse = {
  assetId: string;
  deletedAt: string;
  backgroundSettings: {
    activeBackgroundId: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;
};

export const requestBackgroundUploadUrl = async (input: {
  assetId: string;
  contentType: string;
  sizeBytes: number;
}): Promise<BackgroundUploadUrl> => {
  const response = await axiosClient.post<ApiResponse<BackgroundUploadUrl>>(
    "/background-assets/upload-url",
    input,
  );

  return response.data.data;
};

export const completeBackgroundUpload = async (
  assetId: string,
  input: {
    uploadAttemptId: string;
    title: string;
    createdAt: string;
    updatedAt: string;
  },
): Promise<BackgroundCompletion> => {
  const response = await axiosClient.post<ApiResponse<BackgroundCompletion>>(
    `/background-assets/${assetId}/complete`,
    input,
  );

  return response.data.data;
};

export const getBackgroundReadUrl = async (
  assetId: string,
): Promise<BackgroundReadUrl> => {
  const response = await axiosClient.get<ApiResponse<BackgroundReadUrl>>(
    `/background-assets/${assetId}/read-url`,
  );

  return response.data.data;
};

export const deleteBackgroundAsset = async (
  assetId: string,
  input: { updatedAt: string; deletedAt: string },
): Promise<BackgroundDeleteResponse> => {
  const response = await axiosClient.delete<
    ApiResponse<BackgroundDeleteResponse>
  >(`/background-assets/${assetId}`, { data: input });

  return response.data.data;
};
