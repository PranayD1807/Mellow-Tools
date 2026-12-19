import { ReactNode, useEffect, useRef, useState } from "react";
import { Flex, HStack, Input, Stack, Text, Textarea, VStack } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import {
  DialogBody,
  DialogCloseTrigger,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Formik, Field as FormikField } from "formik";
import { Field } from "@/components/ui/field";
import TagPickerField from "@/components/TagPickerField";
import { Tag } from "@/models/Tag";
import { getTodayDateKey, getUtcDateKey } from "@/helper/date.helper";

export interface DiaryEntryFormValues {
  entryDate: string;
  title: string;
  content: string;
  tags?: string[];
}

const validateForm = (values: { entryDate: string; content: string }) => {
  const errors: { entryDate?: string; content?: string } = {};
  if (!values.entryDate) {
    errors.entryDate = "Date is required";
  }
  if (!values.content || !values.content.trim()) {
    errors.content = "Content is required";
  }
  return errors;
};

interface DiaryEntryDialogProps {
  children?: ReactNode;
  onSave: (values: DiaryEntryFormValues) => Promise<boolean | void>;
  initialValues?: Partial<DiaryEntryFormValues>;
  title?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  availableTags?: Tag[];
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
}

const DiaryEntryDialog: React.FC<DiaryEntryDialogProps> = ({
  children,
  onSave,
  initialValues = {},
  title = "New Diary Entry",
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  availableTags = [],
  onCreateTag,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [pendingTagCreations, setPendingTagCreations] = useState(0);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const sessionRef = useRef(0);
  const creatingTag = pendingTagCreations > 0;

  const open = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const prevOpenRef = useRef(open);

  useEffect(() => {
    if (prevOpenRef.current !== open) {
      sessionRef.current += 1;
      if (!open) {
        setShowDiscardConfirm(false);
      }
      prevOpenRef.current = open;
    }
  }, [open]);

  const setOpen = (newOpen: boolean) => {
    sessionRef.current += 1;
    if (!newOpen) {
      setShowDiscardConfirm(false);
    }
    if (setControlledOpen) {
      setControlledOpen(newOpen);
    } else {
      setUncontrolledOpen(newOpen);
    }
  };

  const formattedInitialValues = {
    entryDate: initialValues.entryDate
      ? getUtcDateKey(initialValues.entryDate)
      : getTodayDateKey(),
    title: initialValues.title || "",
    content: initialValues.content || "",
    tags: initialValues.tags || [],
  };

  return (
    <HStack wrap="wrap" gap="4">
      <Formik
        enableReinitialize
        initialValues={formattedInitialValues}
        validate={validateForm}
        onSubmit={async (values, actions) => {
          if (creatingTag) return;
          const submitSession = sessionRef.current;
          const includeTags =
            values.tags.length > 0 ||
            (initialValues.tags && initialValues.tags.length > 0);
          const result = await onSave({
            entryDate: values.entryDate,
            title: values.title,
            content: values.content,
            ...(includeTags ? { tags: values.tags } : {}),
          });
          if (result !== false && sessionRef.current === submitSession) {
            setOpen(false);
            actions.resetForm();
          }
        }}
      >
        {({
          handleSubmit,
          values,
          errors,
          touched,
          dirty,
          handleChange,
          setFieldValue,
          resetForm,
          isSubmitting,
        }) => {
          const handleRequestClose = () => {
            if (dirty && !isSubmitting) {
              setShowDiscardConfirm(true);
            } else {
              resetForm();
              setOpen(false);
            }
          };

          const wordCount = values.content.trim()
            ? values.content.trim().split(/\s+/).length
            : 0;

          return (
            <DialogRoot
              motionPreset="slide-in-bottom"
              placement="center"
              size={{ base: "lg", md: "xl" }}
              scrollBehavior="inside"
              lazyMount
              open={open}
              onOpenChange={(e) => {
                if (e.open) {
                  setOpen(true);
                } else {
                  handleRequestClose();
                }
              }}
            >
              {children && <DialogTrigger asChild>{children}</DialogTrigger>}
              <DialogContent
                maxH={{ base: "85dvh", md: "80vh" }}
                mx={{ base: 3, md: 0 }}
                borderRadius="2xl"
              >
                <DialogHeader borderBottomWidth="1px" pb={3}>
                  <DialogTitle fontSize="lg" fontWeight="bold">
                    {title}
                  </DialogTitle>
                </DialogHeader>
                <DialogBody py={5}>
                  <form id="diary-entry-form" onSubmit={handleSubmit}>
                    <VStack gap={4} align="stretch">
                      <Stack direction={{ base: "column", sm: "row" }} gap={4} w="100%">
                        <Field
                          label="Date"
                          required
                          invalid={!!(errors.entryDate && touched.entryDate)}
                          errorText={errors.entryDate}
                          w={{ base: "100%", sm: "180px" }}
                          flexShrink={0}
                        >
                          <FormikField
                            as={Input}
                            name="entryDate"
                            type="date"
                            disabled={isSubmitting}
                            value={values.entryDate}
                            onChange={handleChange}
                          />
                        </Field>

                        <Field label="Title (optional)" flex={1} minW={0}>
                          <FormikField
                            as={Input}
                            name="title"
                            placeholder="Give this day a title..."
                            disabled={isSubmitting}
                            value={values.title}
                            onChange={handleChange}
                          />
                        </Field>
                      </Stack>

                      <Field
                        label="Entry"
                        required
                        invalid={!!(errors.content && touched.content)}
                        errorText={errors.content}
                      >
                        <FormikField
                          as={Textarea}
                          name="content"
                          placeholder="Write your thoughts..."
                          rows={10}
                          minH={{ base: "180px", md: "240px" }}
                          resize="vertical"
                          lineHeight="1.7"
                          fontSize="md"
                          p={3.5}
                          borderRadius="lg"
                          disabled={isSubmitting}
                          value={values.content}
                          onChange={handleChange}
                        />
                        <Flex justifyContent="flex-end" w="100%" mt={1}>
                          <Text fontSize="xs" color="fg.muted">
                            {wordCount} {wordCount === 1 ? "word" : "words"} · {values.content.length}{" "}
                            {values.content.length === 1 ? "char" : "chars"}
                          </Text>
                        </Flex>
                      </Field>

                      <TagPickerField
                        availableTags={availableTags}
                        selectedTagIds={values.tags}
                        onChange={(nextTags) => setFieldValue("tags", nextTags)}
                        onCreateTag={
                          onCreateTag
                            ? async (name, color) => {
                                const startSession = sessionRef.current;
                                const created = await onCreateTag(name, color);
                                return sessionRef.current === startSession ? created : null;
                              }
                            : undefined
                        }
                        onCreatingChange={(creating) =>
                          setPendingTagCreations((c) => (creating ? c + 1 : Math.max(0, c - 1)))
                        }
                        dropdownPlacement="top"
                      />

                      {showDiscardConfirm && (
                        <VStack
                          w="100%"
                          p={3}
                          borderRadius="md"
                          borderWidth="1px"
                          borderColor="orange.400"
                          bg="orange.500/10"
                          alignItems="start"
                          gap={2}
                        >
                          <Text fontSize="sm" fontWeight="medium">
                            You have unsaved changes. Discard them?
                          </Text>
                          <HStack gap={2}>
                            <Button
                              size="xs"
                              colorPalette="red"
                              onClick={() => {
                                resetForm();
                                setOpen(false);
                              }}
                            >
                              Discard
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => setShowDiscardConfirm(false)}
                            >
                              Keep Editing
                            </Button>
                          </HStack>
                        </VStack>
                      )}
                    </VStack>
                  </form>
                </DialogBody>
                <DialogFooter borderTopWidth="1px" pt={3}>
                  <Button variant="outline" onClick={handleRequestClose}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    form="diary-entry-form"
                    loading={isSubmitting || creatingTag}
                    disabled={isSubmitting || creatingTag}
                  >
                    Save
                  </Button>
                </DialogFooter>
                <DialogCloseTrigger />
              </DialogContent>
            </DialogRoot>
          );
        }}
      </Formik>
    </HStack>
  );
};

export default DiaryEntryDialog;
