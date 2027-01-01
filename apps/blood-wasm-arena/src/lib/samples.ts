export type SamplePage = {
  id: string;
  label: string;
  path: string;
};

export const SAMPLES: SamplePage[] = [
  { id: "tiny", label: "Tiny fixture (~0.4 KB)", path: "/samples/tiny.html" },
  { id: "shop", label: "Shop index (~0.8 KB)", path: "/samples/shop.html" },
  { id: "article", label: "Article (~24 KB)", path: "/samples/article.html" },
  { id: "docs", label: "Docs (~180 KB)", path: "/samples/docs.html" },
];
