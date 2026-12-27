package com.casahub.meal;

import com.casahub.task.TaskDtos;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class MealDtos {
    private MealDtos() {}

    public record IngredientResponse(
            Long id,
            Long productId,
            String productName,
            String name,
            BigDecimal quantity,
            String unit,
            String notes,
            BigDecimal currentStock,
            Boolean inStock,
            BigDecimal missingQuantity
    ) {}

    public record RecipeResponse(
            Long id,
            String name,
            String description,
            int servings,
            Integer prepMinutes,
            String instructions,
            String tags,
            List<IngredientResponse> ingredients,
            int linkedIngredientsCount,
            int missingIngredientsCount,
            boolean canCookNow
    ) {}

    public record SaveIngredientRequest(
            Long productId,
            @NotBlank @Size(max = 180) String name,
            @NotNull @DecimalMin("0.01") BigDecimal quantity,
            @Size(max = 24) String unit,
            @Size(max = 160) String notes
    ) {}

    public record SaveRecipeRequest(
            @NotBlank @Size(max = 180) String name,
            String description,
            @Min(1) @Max(50) Integer servings,
            @Min(0) Integer prepMinutes,
            String instructions,
            @Size(max = 200) String tags,
            @Valid List<SaveIngredientRequest> ingredients
    ) {}

    public record MealSlotResponse(
            Long id,
            LocalDate planDate,
            MealType mealType,
            Long recipeId,
            String recipeName,
            String customTitle,
            String displayTitle,
            int servings,
            TaskDtos.UserRef cook,
            String notes
    ) {}

    public record DayPlanResponse(
            LocalDate date,
            MealSlotResponse breakfast,
            MealSlotResponse lunch,
            MealSlotResponse dinner
    ) {}

    public record WeekPlanResponse(
            LocalDate mondayDate,
            LocalDate sundayDate,
            List<DayPlanResponse> days
    ) {}

    public record SaveMealSlotRequest(
            @NotNull LocalDate planDate,
            @NotNull MealType mealType,
            Long recipeId,
            @Size(max = 180) String customTitle,
            Long cookUserId,
            @Min(1) @Max(50) Integer servings,
            String notes
    ) {}

    public record SaveWeekPlanRequest(
            @NotNull @Valid List<SaveMealSlotRequest> slots
    ) {}

    public record SyncShoppingItem(
            Long productId,
            String name,
            BigDecimal requiredQuantity,
            BigDecimal inStockQuantity,
            BigDecimal missingQuantity,
            String unit,
            String category,
            String status
    ) {}

    public record SyncShoppingResponse(
            LocalDate mondayDate,
            boolean applied,
            int plannedRecipesCount,
            int addedCount,
            int updatedCount,
            int alreadyInListCount,
            List<SyncShoppingItem> items
    ) {}
}
