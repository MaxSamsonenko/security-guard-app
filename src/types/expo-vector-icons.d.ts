declare module "@expo/vector-icons/createIconSet" {
  import type { ComponentType } from "react";

  type IconProps = {
    color?: string;
    name: string;
    size?: number;
  };

  export default function createIconSet(
    glyphMap: Record<string, number | string>,
    fontName: string,
    expoAssetId: number
  ): ComponentType<IconProps>;
}
