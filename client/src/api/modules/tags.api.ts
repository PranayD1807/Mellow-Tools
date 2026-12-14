import { ApiResponse } from "@/models/ApiResponse";
import privateClient from "@/api/client/private.client";
import { handleApiError } from "@/helper/error.helper";
import { Tag, CreateTagData } from "@/models/Tag";

const tagEndpoints = {
  list: "tags",
  create: "tags",
  get: "tags/{id}",
  update: "tags/{id}",
  delete: "tags/{id}",
  bulkUpdate: "tags/bulk-update",
};

const tagsApi = {
  getAll: async (
    params: { page?: number; limit?: number; sort?: string } = {},
    signal?: AbortSignal
  ): Promise<ApiResponse<Tag[]>> => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append("fields", "-user");
      if (params.page) queryParams.append("page", params.page.toString());
      if (params.limit) queryParams.append("limit", params.limit.toString());
      if (params.sort) queryParams.append("sort", params.sort);

      const endpoint = `${tagEndpoints.list}?${queryParams.toString()}`;
      const response = await privateClient.get<ApiResponse<Tag[]>>(endpoint, { signal });

      const decryptedTags = await Promise.all(
        (response.data.data || []).map(async (tag) =>
          Object.assign(new Tag(), tag).decrypt()
        )
      );

      decryptedTags.sort((a, b) =>
        (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })
      );

      return {
        status: response.data.status,
        data: decryptedTags,
        results: response.data.results || 0,
        page: response.data.page || 1,
        limit: response.data.limit || params.limit || 100,
        totalPages: response.data.totalPages || 0,
        totalResults: response.data.totalResults || 0,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  create: async (
    data: Partial<CreateTagData>
  ): Promise<ApiResponse<Tag | null>> => {
    try {
      const createItemInstance = Object.assign(new CreateTagData(), data);
      const encryptedData = await createItemInstance.encrypt();

      const response = await privateClient.post<ApiResponse<Tag>>(
        tagEndpoints.create,
        encryptedData
      );

      return {
        status: response.data.status,
        data: response.data.data
          ? await Object.assign(new Tag(), response.data.data).decrypt()
          : null,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  update: async (
    id: string,
    data: Partial<CreateTagData>
  ): Promise<ApiResponse<Tag | null>> => {
    try {
      const updateItemInstance = Object.assign(new CreateTagData(), data);
      const encryptedData = await updateItemInstance.encrypt();

      const endpoint = tagEndpoints.update.replace("{id}", id);
      const response = await privateClient.patch<ApiResponse<Tag>>(
        endpoint,
        encryptedData
      );

      return {
        status: response.data.status,
        data: response.data.data
          ? await Object.assign(new Tag(), response.data.data).decrypt()
          : null,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  delete: async (id: string): Promise<ApiResponse<null>> => {
    try {
      const endpoint = tagEndpoints.delete.replace("{id}", id);
      const response = await privateClient.delete<ApiResponse<null>>(endpoint);

      return {
        status: response.data.status,
        data: null,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },
};

export default tagsApi;
