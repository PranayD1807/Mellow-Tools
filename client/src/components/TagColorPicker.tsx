import React from "react";
import { Box, chakra, HStack } from "@chakra-ui/react";
import { MdColorize } from "react-icons/md";

const TAG_COLORS = [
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
  const dim = size === "md" ? "22px" : "18px";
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
          boxShadow={value === color ? "0 0 0 1px white inset" : "none"}
          transition="transform 0.1s ease"
          _hover={{ transform: "scale(1.12)" }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(color)}
          aria-label={`Select color ${color}`}
        />
      ))}

      <Box
        as="label"
        position="relative"
        display="inline-flex"
        alignItems="center"
        justifyContent="center"
        w={dim}
        h={dim}
        borderRadius="full"
        cursor="pointer"
        border={isCustom ? "2px solid" : "1px solid"}
        borderColor={isCustom ? "fg" : "border"}
        style={{
          background: isCustom
            ? value
            : "conic-gradient(#e53e3e, #dd6b20, #d69e2e, #38a169, #3182ce, #805ad5, #d53f8c, #e53e3e)",
        }}
        color="#fff"
        title="Custom color"
        transition="transform 0.1s ease"
        _hover={{ transform: "scale(1.12)" }}
        onMouseDown={(e) => e.preventDefault()}
      >
        <MdColorize size={size === "md" ? 12 : 10} style={{ filter: "drop-shadow(0 1px 1px rgba(0,0,0,0.6))" }} />
        <chakra.input
          type="color"
          value={value || TAG_COLORS[0]}
          onChange={(e) => onChange(e.target.value)}
          position="absolute"
          inset={0}
          w="100%"
          h="100%"
          opacity={0}
          cursor="pointer"
          aria-label="Custom tag color"
        />
      </Box>
    </HStack>
  );
};

export default TagColorPicker;
