export type Song = {
  id: string;
  title: string;
  src: string;
  isRecommended: boolean;
  isCustom?: boolean;
  createdAt?: number;
  updatedAt?: number;
};
