import React from "react";
import { chakra, HStack, Text } from "@chakra-ui/react";

export const TAG_COLORS = [
  "#3182ce",
  "#2b6cb0",
  "#38a169",
  "#2f855a",
  "#805ad5",
  "#6b46c1",
  "#d69e2e",
  "#dd6b20",
  "#e53e3e",
  "#d53f8c",
  "#319795",
  "#4a5568",
];

interface TagColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  size?: "sm" | "md";
}

const TagColorPicker: React.FC<TagColorPickerProps> = ({
  value,
  onChange,
  size = "sm",
}) => {
  const dim = size === "md" ? "20px" : "16px";
  const isCustom = !TAG_COLORS.includes(value);

  return (
    <HStack gap={1.5} wrap="wrap" align="center">
      {TAG_COLORS.map((color) => (
        <chakra.button
          key={color}
          type="button"
          w={dim}
          h={dim}
          borderRadius="full"
          bg={color}
          border={value === color ? "2px solid" : "1px solid transparent"}
          borderColor={value === color ? "fg" : "transparent"}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(color)}
          aria-label={`Select color ${color}`}
        />
      ))}

      <chakra.label
        display="inline-flex"
        alignItems="center"
        gap={1}
        cursor="pointer"
        title="Custom color"
        onMouseDown={(e) => e.preventDefault()}
      >
        <chakra.input
          type="color"
          value={value || TAG_COLORS[0]}
          onChange={(e) => onChange(e.target.value)}
          w={dim}
          h={dim}
          p={0}
          border="none"
          borderRadius="full"
          cursor="pointer"
          bg="transparent"
          aria-label="Custom tag color"
        />
        <Text fontSize="xs" color={isCustom ? "fg" : "fg.muted"} fontWeight={isCustom ? "semibold" : "normal"}>
          Custom
        </Text>
      </chakra.label>
    </HStack>
  );
};

export default TagColorPicker;
