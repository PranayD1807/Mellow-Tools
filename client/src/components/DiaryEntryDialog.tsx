import { ReactNode, useEffect, useRef, useState } from "react";
import { HStack, Input, Text, Textarea, VStack } from "@chakra-ui/react";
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

          return (
            <DialogRoot
              motionPreset="slide-in-bottom"
              placement="center"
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
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{title}</DialogTitle>
                </DialogHeader>
                <DialogBody>
                  <form id="diary-entry-form" onSubmit={handleSubmit}>
                    <VStack gap={4}>
                      <Field
                        label="Date"
                        required
                        invalid={!!(errors.entryDate && touched.entryDate)}
                        errorText={errors.entryDate}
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

                      <Field label="Title (optional)">
                        <FormikField
                          as={Input}
                          name="title"
                          placeholder="Give this day a title..."
                          disabled={isSubmitting}
                          value={values.title}
                          onChange={handleChange}
                        />
                      </Field>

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
                          rows={6}
                          disabled={isSubmitting}
                          value={values.content}
                          onChange={handleChange}
                        />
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
                <DialogFooter>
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
