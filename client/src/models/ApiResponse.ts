export interface ApiResponse<T> {
  status: string;
  results?: number;
  totalResults?: number;
  totalPages?: number;
  page?: number;
  limit?: number;
  data: T;
  err?: {
    message: string;
    status?: string;
  };
}

export interface TaggedBulkUpdateResult {
  matchedCount: number;
  modifiedCount: number;
  reconciledTags?: Array<{ id: string; tags: string[] }>;
}
