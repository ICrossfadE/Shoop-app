import {
  IconApple, IconBasket, IconBook, IconBottle, IconBread, IconCar,
  IconCarrot, IconCookie, IconCup, IconDeviceMobile, IconEgg, IconFish,
  IconGift, IconHeart, IconHome, IconMeat, IconMilk, IconPackage, IconPaw,
  IconPill, IconPlant, IconShirt, IconSparkles, IconTag, IconTools, IconWallet,
} from "@tabler/icons-react";
import type { Category, CategoryIcon } from "@/lib/categories";

// Everyday shopping groups and general-purpose symbols keep the picker compact.
export const categoryIcons = {
  basket: { icon: IconBasket, label: "Покупки" },
  sparkles: { icon: IconSparkles, label: "Догляд і краса" },
  heart: { icon: IconHeart, label: "Улюблене" },
  package: { icon: IconPackage, label: "Пакунки" },
  tag: { icon: IconTag, label: "Знижки" },
  wallet: { icon: IconWallet, label: "Фінанси" },
  apple: { icon: IconApple, label: "Фрукти" },
  carrot: { icon: IconCarrot, label: "Овочі" },
  meat: { icon: IconMeat, label: "М’ясо" },
  fish: { icon: IconFish, label: "Риба" },
  egg: { icon: IconEgg, label: "Яйця" },
  bread: { icon: IconBread, label: "Хліб і випічка" },
  milk: { icon: IconMilk, label: "Молочне" },
  cup: { icon: IconCup, label: "Кава і чай" },
  bottle: { icon: IconBottle, label: "Напої" },
  cookie: { icon: IconCookie, label: "Солодощі" },
  home: { icon: IconHome, label: "Дім і побут" },
  shirt: { icon: IconShirt, label: "Одяг" },
  pill: { icon: IconPill, label: "Здоров’я" },
  paw: { icon: IconPaw, label: "Для тварин" },
  tools: { icon: IconTools, label: "Інструменти" },
  "device-mobile": { icon: IconDeviceMobile, label: "Техніка" },
  gift: { icon: IconGift, label: "Подарунки" },
  plant: { icon: IconPlant, label: "Сад і рослини" },
  book: { icon: IconBook, label: "Книги й навчання" },
  car: { icon: IconCar, label: "Авто" },
} satisfies Record<CategoryIcon, { icon: typeof IconBasket; label: string }>;

const visuals: { icon: CategoryIcon; color: string }[] = [
  { icon: "basket", color: "#4c9c7b" },
  { icon: "sparkles", color: "#578db5" },
  { icon: "heart", color: "#b76187" },
  { icon: "package", color: "#8a70b7" },
  { icon: "tag", color: "#b67c4f" },
  { icon: "wallet", color: "#469d95" },
];

// Keep the previous appearance for every category without a saved preference.
export function categoryVisual({ id, icon, color }: Pick<Category, "id" | "icon" | "color">) {
  let hash = 0;
  for (const character of id) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) | 0;
  const fallback = visuals[(hash >>> 0) % visuals.length];
  return { icon: icon ?? fallback.icon, color: color ?? fallback.color };
}

// A decorative icon accompanies the visible category name.
export default function CategoryVisual({ category }: { category: Pick<Category, "id" | "icon"> }) {
  const { icon: Icon } = categoryIcons[categoryVisual(category).icon];
  return <span className="category-visual"><Icon size={19} aria-hidden="true" /></span>;
}
