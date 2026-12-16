import { ReactNode, useState } from "react";
import { HStack, VStack, Input, Textarea } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import {
  DialogActionTrigger,
  DialogBody,
  DialogCloseTrigger,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogRoot,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Formik, Field as FormikField } from "formik";
import { Field } from "@/components/ui/field";
import TagPickerField from "@/components/TagPickerField";
import { Tag } from "@/models/Tag";

const validateForm = (values: { title: string; text?: string }) => {
  const errors: { title?: string; text?: string } = {};

  if (!values.title) {
    errors.title = "Title is required";
  }

  if (!values.text) {
    errors.text = "Text is required";
  }

  return errors;
};

interface NoteDialogProps {
  children?: ReactNode;
  onSave: (values: { title: string; text: string; tags?: string[] }) => Promise<boolean | void>;
  initialValues?: Partial<{ title: string; text: string; tags?: string[] }>;
  title?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  availableTags?: Tag[];
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
}

const NoteDialog: React.FC<NoteDialogProps> = ({
  children,
  onSave,
  initialValues = {},
  title = "Add Note",
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  availableTags = [],
  onCreateTag,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [pendingTagCreations, setPendingTagCreations] = useState(0);
  const creatingTag = pendingTagCreations > 0;

  const open = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const setOpen = (newOpen: boolean) => {
    if (setControlledOpen) {
      setControlledOpen(newOpen);
    } else {
      setUncontrolledOpen(newOpen);
    }
  };

  const formattedInitialValues = {
    title: initialValues.title || "",
    text: initialValues.text || "",
    tags: initialValues.tags || [],
  };

  return (
    <HStack wrap="wrap" gap="4" w="100%">
      <DialogRoot
        motionPreset="slide-in-bottom"
        placement="center"
        lazyMount
        open={open}
        onOpenChange={(e) => setOpen(e.open)}
      >
        {children && <DialogTrigger asChild>{children}</DialogTrigger>}
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <Formik
              enableReinitialize
              initialValues={formattedInitialValues}
              validate={validateForm}
              onSubmit={async (values, actions) => {
                if (creatingTag) return;
                const includeTags =
                  values.tags.length > 0 ||
                  (initialValues.tags && initialValues.tags.length > 0);
                const result = await onSave({
                  title: values.title,
                  text: values.text,
                  ...(includeTags ? { tags: values.tags } : {}),
                });
                if (result !== false) {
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
                handleChange,
                setFieldValue,
                isSubmitting,
              }) => (
                <form onSubmit={handleSubmit}>
                  <VStack gap={4}>
                    {/* Title Field */}
                    <Field
                      label="Title"
                      required
                      errorText={errors.title}
                      invalid={touched.title && !!errors.title}
                    >
                      <FormikField
                        name="title"
                        as={Input}
                        placeholder="Note Title"
                        variant="outline"
                        onChange={handleChange}
                        value={values.title}
                      />
                    </Field>

                    {/* Text Field */}
                    <Field
                      label="Text"
                      required
                      errorText={errors.text}
                      invalid={touched.text && !!errors.text}
                    >
                      <FormikField
                        name="text"
                        as={Textarea}
                        placeholder="Enter note text"
                        variant="outline"
                        onChange={handleChange}
                        value={values.text || ""}
                      />
                    </Field>

                    <TagPickerField
                      availableTags={availableTags}
                      selectedTagIds={values.tags}
                      onChange={(nextTags) => setFieldValue("tags", nextTags)}
                      onCreateTag={onCreateTag}
                      disabled={isSubmitting}
                      dropdownPlacement="top"
                      onCreatingChange={(creating) =>
                        setPendingTagCreations((count) => count + (creating ? 1 : -1))
                      }
                    />

                    <DialogFooter justifyContent="flex-end" w="100%">
                      <DialogActionTrigger asChild>
                        <Button variant="outline">Cancel</Button>
                      </DialogActionTrigger>
                      <Button type="submit" loading={isSubmitting} disabled={isSubmitting || creatingTag}>
                        Save
                      </Button>
                    </DialogFooter>
                  </VStack>
                </form>
              )}
            </Formik>
          </DialogBody>
          <DialogCloseTrigger />
        </DialogContent>
      </DialogRoot>
    </HStack>
  );
};

export default NoteDialog;
