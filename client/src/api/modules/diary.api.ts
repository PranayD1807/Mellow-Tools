import { ApiResponse, TaggedBulkUpdateResult } from "@/models/ApiResponse";
import privateClient from "@/api/client/private.client";
import { handleApiError } from "@/helper/error.helper";
import { toUtcMidnightIso } from "@/helper/date.helper";
import {
  CreateDiaryEntryData,
  DiaryCalendarDay,
  DiaryEntry,
} from "@/models/DiaryEntry";

const diaryEndpoints = {
  list: "diary",
  create: "diary",
  get: "diary/{id}",
  update: "diary/{id}",
  delete: "diary/{id}",
  bulkUpdate: "diary/bulk-update",
  calendar: "diary/calendar",
};

export interface DiaryQueryParams {
  page?: number;
  limit?: number;
  sort?: string;
  tags?: string[];
  dateFrom?: string;
  dateTo?: string;
}

const diaryApi = {
  getAll: async (
    params: DiaryQueryParams = {},
    signal?: AbortSignal
  ): Promise<ApiResponse<DiaryEntry[]>> => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append("fields", "-user");
      if (params.page) queryParams.append("page", params.page.toString());
      if (params.limit) queryParams.append("limit", params.limit.toString());
      if (params.sort) queryParams.append("sort", params.sort);
      if (params.tags && params.tags.length > 0) {
        queryParams.append("tags[in]", params.tags.join(","));
      }
      if (params.dateFrom) {
        queryParams.append("entryDate[gte]", toUtcMidnightIso(params.dateFrom));
      }
      if (params.dateTo) {
        queryParams.append("entryDate[lte]", toUtcMidnightIso(params.dateTo));
      }

      const endpoint = `${diaryEndpoints.list}?${queryParams.toString()}`;
      const response = await privateClient.get<ApiResponse<DiaryEntry[]>>(
        endpoint,
        { signal }
      );

      const decryptedEntries = await Promise.all(
        (response.data.data || []).map(async (entry) =>
          Object.assign(new DiaryEntry(), entry).decrypt()
        )
      );

      return {
        status: response.data.status,
        data: decryptedEntries,
        results: response.data.results || 0,
        page: response.data.page || 1,
        limit: response.data.limit || params.limit || 20,
        totalPages: response.data.totalPages || 0,
        totalResults: response.data.totalResults || 0,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  // Raw version for E2EE migration - returns data without auto-decryption
  getAllRaw: async (
    params: { page?: number; limit?: number; sort?: string } = {}
  ): Promise<ApiResponse<DiaryEntry[]>> => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append("fields", "-user");
      if (params.page) queryParams.append("page", params.page.toString());
      if (params.limit) queryParams.append("limit", params.limit.toString());
      if (params.sort) queryParams.append("sort", params.sort);

      const endpoint = `${diaryEndpoints.list}?${queryParams.toString()}`;
      const response = await privateClient.get<ApiResponse<DiaryEntry[]>>(endpoint);

      const rawEntries = (response.data.data || []).map((entry) =>
        Object.assign(new DiaryEntry(), entry)
      );

      return {
        status: response.data.status,
        data: rawEntries,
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

  get: async (id: string): Promise<ApiResponse<DiaryEntry | null>> => {
    try {
      const endpoint = diaryEndpoints.get.replace("{id}", id);
      const response = await privateClient.get<ApiResponse<DiaryEntry>>(endpoint);

      const decryptedEntry = response.data.data
        ? await Object.assign(new DiaryEntry(), response.data.data).decrypt()
        : null;

      return {
        status: response.data.status,
        data: decryptedEntry,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  create: async (
    data: Partial<CreateDiaryEntryData>
  ): Promise<ApiResponse<DiaryEntry | null>> => {
    try {
      const normalizedData = {
        ...data,
        ...(data.entryDate ? { entryDate: toUtcMidnightIso(data.entryDate) } : {}),
      };
      const instance = Object.assign(new CreateDiaryEntryData(), normalizedData);
      const encryptedData = await instance.encrypt();

      const response = await privateClient.post<ApiResponse<DiaryEntry>>(
        diaryEndpoints.create,
        encryptedData
      );

      return {
        status: response.data.status,
        data: response.data.data
          ? await Object.assign(new DiaryEntry(), response.data.data).decrypt()
          : null,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  update: async (
    id: string,
    data: Partial<CreateDiaryEntryData>
  ): Promise<ApiResponse<DiaryEntry | null>> => {
    try {
      const sanitizedData = Object.fromEntries(
        Object.entries(data).filter(([_, value]) => value !== undefined)
      ) as Partial<CreateDiaryEntryData>;
      if (sanitizedData.entryDate) {
        sanitizedData.entryDate = toUtcMidnightIso(sanitizedData.entryDate);
      }

      const instance = Object.assign(new CreateDiaryEntryData(), sanitizedData);
      const encryptedData = await instance.encrypt();

      const endpoint = diaryEndpoints.update.replace("{id}", id);
      const response = await privateClient.patch<ApiResponse<DiaryEntry>>(
        endpoint,
        encryptedData
      );

      return {
        status: response.data.status,
        data: response.data.data
          ? await Object.assign(new DiaryEntry(), response.data.data).decrypt()
          : null,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  delete: async (id: string): Promise<ApiResponse<null>> => {
    try {
      const endpoint = diaryEndpoints.delete.replace("{id}", id);
      const response = await privateClient.delete<ApiResponse<null>>(endpoint);

      return {
        status: response.data.status,
        data: null,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  bulkUpdate: async (
    updates: Array<{ id: string; data: Partial<CreateDiaryEntryData> }>
  ): Promise<ApiResponse<TaggedBulkUpdateResult>> => {
    try {
      const encryptedUpdates = await Promise.all(
        updates.map(async (update) => {
          const sanitizedData = Object.fromEntries(
            Object.entries(update.data).filter(([_, value]) => value !== undefined)
          ) as Partial<CreateDiaryEntryData>;
          if (sanitizedData.entryDate) {
            sanitizedData.entryDate = toUtcMidnightIso(sanitizedData.entryDate);
          }
          const instance = Object.assign(new CreateDiaryEntryData(), sanitizedData);
          const encryptedData = await instance.encrypt();
          return { id: update.id, data: encryptedData };
        })
      );

      const response = await privateClient.patch<ApiResponse<TaggedBulkUpdateResult>>(
        diaryEndpoints.bulkUpdate,
        { updates: encryptedUpdates }
      );
      return {
        status: response.data.status,
        data: response.data.data,
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },

  getCalendar: async (
    params: { year: number; month: number; tags?: string[] },
    signal?: AbortSignal
  ): Promise<ApiResponse<DiaryCalendarDay[]>> => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append("year", params.year.toString());
      queryParams.append("month", params.month.toString());
      if (params.tags && params.tags.length > 0) {
        queryParams.append("tags", params.tags.join(","));
      }

      const endpoint = `${diaryEndpoints.calendar}?${queryParams.toString()}`;
      const response = await privateClient.get<ApiResponse<DiaryCalendarDay[]>>(
        endpoint,
        { signal }
      );

      return {
        status: response.data.status,
        data: response.data.data || [],
      };
    } catch (err: unknown) {
      return handleApiError(err);
    }
  },
};

export default diaryApi;
