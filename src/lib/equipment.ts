export type CategoryId = "pc" | "av" | "accessory" | "display";

export type Equipment = {
  id: string;
  name: string;
  category: CategoryId;
  description: string;
};

export const CATEGORY_LABELS: Record<CategoryId, { label: string }> = {
  pc: { label: "PC" },
  av: { label: "映像・音響" },
  accessory: { label: "周辺機器" },
  display: { label: "ディスプレイ" },
};

export const EQUIPMENT: Equipment[] = [
  {
    id: "laptop-01",
    name: "ノートPC（14インチ）",
    category: "pc",
    description: "外出先での打ち合わせ・研修用",
  },
  {
    id: "projector-01",
    name: "プロジェクター",
    category: "av",
    description: "会議室・セミナー用。HDMIケーブル付き",
  },
  {
    id: "webcam-01",
    name: "Webカメラ",
    category: "av",
    description: "オンライン会議用の広角カメラ",
  },
  {
    id: "mic-01",
    name: "会議用スピーカーフォン",
    category: "av",
    description: "最大8名程度の会議向け",
  },
  {
    id: "monitor-01",
    name: "モバイルモニター",
    category: "display",
    description: "15.6インチ。USB-C一本で接続",
  },
  {
    id: "hub-01",
    name: "USB-Cハブ",
    category: "accessory",
    description: "HDMI・LAN・USB-A×3",
  },
];

export function findEquipment(id: string): Equipment | undefined {
  return EQUIPMENT.find((item) => item.id === id);
}

export function categoryLabel(category: CategoryId): string {
  return CATEGORY_LABELS[category]?.label ?? category;
}
