"use client";

import clsx from "clsx";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { type Ingredient } from "~/models/Ingredient";
import { type BaseRecipe, type Recipe } from "~/models/Recipe";
import { MAX_RECIPE_IMAGE_BYTES } from "~/models/recipeImageLimits";
import Heading from "../Heading";
import Button from "../inputs/Button";
import InputRow from "../inputs/InputRow";
import GeneralInformation from "./GeneralInformation";
import Ingredients from "./Ingredients";
import Steps from "./Steps";

import { uploadRecipe } from "~/actions";
import { useRouter } from "~/i18n/navigation";
import { Diet } from "~/models/Diet";
import { convertErrorsToMessage } from "~/util";
import ErrorNotification from "../ErrorNotification";
import LoadingSpinner from "../LoadingSpinner";
import styles from "./EditRecipe.module.css";

type Props = {
  title: string;
  initialRecipe?: Recipe;
  availableTags: string[];
};

const newRecipe: BaseRecipe = {
  name: "New Recipe",
  diet: Diet.enum.meat,
  cookTime: 20,
  publishedAt: "",
  ingredients: [],
  steps: [],
  source: "",
  servings: {
    count: 2,
  },
  tags: [],
};

async function uploadImage(url: string, image: File) {
  try {
    const response = await fetch(url, {
      method: "PUT",
      headers: {
        "Content-Type": image.type,
      },
      body: image,
    });
    return response.ok;
  } catch {
    return false;
  }
}

const EditRecipe = ({ title, initialRecipe, availableTags }: Props) => {
  const t = useTranslations("recipe");

  const [editedRecipe, setEditedRecipe] = useState<BaseRecipe>(
    initialRecipe ?? newRecipe,
  );
  const [recipeImageFile, setRecipeImageFile] = useState<File | undefined>(
    undefined,
  );
  const invalidImageSize =
    recipeImageFile !== undefined &&
    (recipeImageFile.size === 0 ||
      recipeImageFile.size > MAX_RECIPE_IMAGE_BYTES);
  const [savedRecipeID, setSavedRecipeID] = useState(initialRecipe?.id);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [showErrorMessage, setShowErrorMessage] = useState(false);

  const router = useRouter();

  const setIngredients = useCallback(
    (ingredients: Ingredient[]) => {
      setEditedRecipe((prevValue) => ({ ...prevValue, ingredients }));
    },
    [setEditedRecipe],
  );

  const setSteps = useCallback(
    (steps: string[]) => {
      setEditedRecipe((prevValue) => ({ ...prevValue, steps }));
    },
    [setEditedRecipe],
  );

  async function saveRecipe() {
    if (invalidImageSize || isSaving) return;

    setIsSaving(true);

    const recipeClone = structuredClone(editedRecipe);
    // Remove empty ingredients and steps to avoid API error
    recipeClone.ingredients = recipeClone.ingredients.filter((i) => i.name);
    recipeClone.steps = recipeClone.steps.filter((s) => s);
    const result = await uploadRecipe({
      id: savedRecipeID,
      recipe: recipeClone,
      imageSize: recipeImageFile?.size,
    });

    if (result?.validationErrors) {
      setErrorMessage(
        convertErrorsToMessage(result.validationErrors) ?? "Validation error",
      );
      setIsSaving(false);
      setShowErrorMessage(true);
      return;
    }

    if (!result?.data || result?.serverError) {
      setErrorMessage(result?.serverError ?? "Unknown error occured");
      setIsSaving(false);
      setShowErrorMessage(true);
      return;
    }

    const { recipeID, imagePutURL } = result.data;
    setSavedRecipeID(recipeID);

    if (
      recipeImageFile &&
      imagePutURL &&
      !(await uploadImage(imagePutURL, recipeImageFile))
    ) {
      setErrorMessage(t("edit.imageUploadFailed"));
      setIsSaving(false);
      setShowErrorMessage(true);
      return;
    }

    router.push(`/recipes/${recipeID}`);
  }

  return (
    <>
      {isSaving && <LoadingSpinner />}
      <div className={styles.container}>
        <div className={styles.leftSide}>
          <InputRow>
            <Heading>{title}</Heading>
            <Button
              variant="add"
              onClick={saveRecipe}
              disabled={invalidImageSize || isSaving}
              className={styles.saveButton}
            >
              {t("edit.save")}
            </Button>
          </InputRow>
          <GeneralInformation
            recipe={editedRecipe}
            setRecipe={setEditedRecipe}
            recipeImageFile={recipeImageFile}
            invalidImageSize={invalidImageSize}
            setRecipeImageFile={setRecipeImageFile}
            availableTags={availableTags}
          />
          <hr className={styles.horizontalLine} />
          <Ingredients
            initialIngredients={initialRecipe?.ingredients}
            onIngredientsUpdated={setIngredients}
          />
        </div>
        <hr
          className={clsx(styles.horizontalLine, styles.columnHorizontalLine)}
        />
        <div className={styles.rowVerticalLine} />
        <div className={styles.rightSide}>
          <Steps
            initialSteps={initialRecipe?.steps}
            onStepsUpdated={setSteps}
          />
        </div>
      </div>
      <ErrorNotification
        message={errorMessage}
        show={showErrorMessage}
        onHide={() => setShowErrorMessage(false)}
      />
    </>
  );
};

export default EditRecipe;
