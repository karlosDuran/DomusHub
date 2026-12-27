package com.casahub.meal;

import com.casahub.common.BusinessRuleException;
import com.casahub.inventory.Product;
import com.casahub.inventory.ProductCategory;
import com.casahub.inventory.ProductRepository;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.shopping.ShoppingItemSource;
import com.casahub.shopping.ShoppingListItem;
import com.casahub.shopping.ShoppingListItemRepository;
import com.casahub.task.TaskDtos;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class MealService {

    private final RecipeRepository recipeRepository;
    private final RecipeIngredientRepository ingredientRepository;
    private final MealPlanRepository mealPlanRepository;
    private final ProductRepository productRepository;
    private final ShoppingListItemRepository shoppingRepository;
    private final UserRepository userRepository;

    public MealService(
            RecipeRepository recipeRepository,
            RecipeIngredientRepository ingredientRepository,
            MealPlanRepository mealPlanRepository,
            ProductRepository productRepository,
            ShoppingListItemRepository shoppingRepository,
            UserRepository userRepository
    ) {
        this.recipeRepository = recipeRepository;
        this.ingredientRepository = ingredientRepository;
        this.mealPlanRepository = mealPlanRepository;
        this.productRepository = productRepository;
        this.shoppingRepository = shoppingRepository;
        this.userRepository = userRepository;
    }

    // ---- Recipes ----

    public List<MealDtos.RecipeResponse> listRecipes(Boolean cookableOnly, String search) {
        List<Recipe> recipes = recipeRepository.findAllByOrderByNameAsc();
        if (recipes.isEmpty()) return List.of();

        List<Long> recipeIds = recipes.stream().map(Recipe::getId).toList();
        Map<Long, List<RecipeIngredient>> byRecipe = ingredientRepository
                .findByRecipeIdInOrderByIdAsc(recipeIds)
                .stream()
                .collect(Collectors.groupingBy(RecipeIngredient::getRecipeId));

        Set<Long> productIds = byRecipe.values().stream()
                .flatMap(List::stream)
                .map(RecipeIngredient::getProductId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, Product> products = productIds.isEmpty()
                ? Map.of()
                : productRepository.findAllById(productIds).stream()
                        .collect(Collectors.toMap(Product::getId, Function.identity()));

        String q = search != null ? search.trim().toLowerCase(Locale.ROOT) : "";

        return recipes.stream()
                .map(r -> toRecipeResponse(r, byRecipe.getOrDefault(r.getId(), List.of()), products))
                .filter(r -> !Boolean.TRUE.equals(cookableOnly) || r.canCookNow())
                .filter(r -> {
                    if (q.isEmpty()) return true;
                    if (r.name().toLowerCase(Locale.ROOT).contains(q)) return true;
                    if (r.tags() != null && r.tags().toLowerCase(Locale.ROOT).contains(q)) return true;
                    return r.ingredients().stream()
                            .anyMatch(ing -> ing.name().toLowerCase(Locale.ROOT).contains(q));
                })
                .toList();
    }

    public MealDtos.RecipeResponse getRecipe(Long id) {
        Recipe r = recipeRepository.findById(id)
                .orElseThrow(() -> new BusinessRuleException("RECIPE_NOT_FOUND", "Receta no encontrada.", HttpStatus.NOT_FOUND));
        List<RecipeIngredient> ings = ingredientRepository.findByRecipeIdOrderByIdAsc(id);
        Set<Long> pIds = ings.stream().map(RecipeIngredient::getProductId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, Product> products = pIds.isEmpty()
                ? Map.of()
                : productRepository.findAllById(pIds).stream()
                        .collect(Collectors.toMap(Product::getId, Function.identity()));
        return toRecipeResponse(r, ings, products);
    }

    @Transactional
    public MealDtos.RecipeResponse createRecipe(MealDtos.SaveRecipeRequest req, Long actorUserId) {
        Recipe r = new Recipe();
        applyRecipe(r, req);
        r.setCreatedBy(actorUserId);
        r = recipeRepository.save(r);
        saveIngredients(r.getId(), req.ingredients());
        return getRecipe(r.getId());
    }

    @Transactional
    public MealDtos.RecipeResponse updateRecipe(Long id, MealDtos.SaveRecipeRequest req) {
        Recipe r = recipeRepository.findById(id)
                .orElseThrow(() -> new BusinessRuleException("RECIPE_NOT_FOUND", "Receta no encontrada.", HttpStatus.NOT_FOUND));
        applyRecipe(r, req);
        r.setUpdatedAt(OffsetDateTime.now());
        recipeRepository.save(r);
        ingredientRepository.deleteByRecipeId(id);
        ingredientRepository.flush();
        saveIngredients(id, req.ingredients());
        return getRecipe(id);
    }

    @Transactional
    public void deleteRecipe(Long id) {
        if (!recipeRepository.existsById(id)) {
            throw new BusinessRuleException("RECIPE_NOT_FOUND", "Receta no encontrada.", HttpStatus.NOT_FOUND);
        }
        recipeRepository.deleteById(id);
    }

    // ---- Weekly Meal Plan ----

    public MealDtos.WeekPlanResponse getWeekPlan(LocalDate anyDateInWeek) {
        LocalDate monday = anyDateInWeek.with(DayOfWeek.MONDAY);
        LocalDate sunday = monday.plusDays(6);

        List<MealPlan> plans = mealPlanRepository.findByPlanDateBetweenOrderByPlanDateAscMealTypeAsc(monday, sunday);
        Map<Long, User> users = userRepository.findAllByOrderByIdAsc().stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Set<Long> recipeIds = plans.stream().map(MealPlan::getRecipeId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, Recipe> recipes = recipeIds.isEmpty()
                ? Map.of()
                : recipeRepository.findAllById(recipeIds).stream()
                        .collect(Collectors.toMap(Recipe::getId, Function.identity()));

        Map<LocalDate, Map<MealType, MealPlan>> byDate = new HashMap<>();
        for (MealPlan p : plans) {
            byDate.computeIfAbsent(p.getPlanDate(), k -> new EnumMap<>(MealType.class)).put(p.getMealType(), p);
        }

        List<MealDtos.DayPlanResponse> days = new ArrayList<>(7);
        for (int i = 0; i < 7; i++) {
            LocalDate d = monday.plusDays(i);
            Map<MealType, MealPlan> slots = byDate.getOrDefault(d, Map.of());
            days.add(new MealDtos.DayPlanResponse(
                    d,
                    toSlotResponse(slots.get(MealType.BREAKFAST), recipes, users),
                    toSlotResponse(slots.get(MealType.LUNCH), recipes, users),
                    toSlotResponse(slots.get(MealType.DINNER), recipes, users)
            ));
        }

        return new MealDtos.WeekPlanResponse(monday, sunday, days);
    }

    @Transactional
    public MealDtos.WeekPlanResponse saveWeekPlan(LocalDate anyDateInWeek, MealDtos.SaveWeekPlanRequest req) {
        LocalDate monday = anyDateInWeek.with(DayOfWeek.MONDAY);
        LocalDate sunday = monday.plusDays(6);

        for (MealDtos.SaveMealSlotRequest slot : req.slots()) {
            if (slot.planDate().isBefore(monday) || slot.planDate().isAfter(sunday)) {
                throw new BusinessRuleException(
                        "SLOT_OUT_OF_WEEK",
                        "La fecha " + slot.planDate() + " no pertenece a la semana del " + monday + ".",
                        HttpStatus.BAD_REQUEST
                );
            }

            String customTitle = trimToNull(slot.customTitle());
            if (slot.recipeId() == null && customTitle == null) {
                mealPlanRepository.findByPlanDateAndMealType(slot.planDate(), slot.mealType())
                        .ifPresent(mealPlanRepository::delete);
                continue;
            }

            if (slot.recipeId() != null && !recipeRepository.existsById(slot.recipeId())) {
                throw new BusinessRuleException("RECIPE_NOT_FOUND", "Receta no encontrada.", HttpStatus.BAD_REQUEST);
            }
            if (slot.cookUserId() != null && !userRepository.existsById(slot.cookUserId())) {
                throw new BusinessRuleException("USER_NOT_FOUND", "Persona asignada no encontrada.", HttpStatus.BAD_REQUEST);
            }

            MealPlan entity = mealPlanRepository
                    .findByPlanDateAndMealType(slot.planDate(), slot.mealType())
                    .orElseGet(MealPlan::new);
            entity.setPlanDate(slot.planDate());
            entity.setMealType(slot.mealType());
            entity.setRecipeId(slot.recipeId());
            entity.setCustomTitle(customTitle);
            entity.setCookUserId(slot.cookUserId());
            entity.setServings(slot.servings() != null ? slot.servings() : 7);
            entity.setNotes(trimToNull(slot.notes()));
            entity.setUpdatedAt(OffsetDateTime.now());
            mealPlanRepository.save(entity);
        }

        return getWeekPlan(monday);
    }

    // ---- Sync Weekly Missing Ingredients to Shopping List ----

    @Transactional
    public MealDtos.SyncShoppingResponse syncWeekToShopping(
            LocalDate anyDateInWeek,
            boolean apply,
            Long actorUserId
    ) {
        LocalDate monday = anyDateInWeek.with(DayOfWeek.MONDAY);
        LocalDate sunday = monday.plusDays(6);

        List<MealPlan> plans = mealPlanRepository.findByPlanDateBetweenOrderByPlanDateAscMealTypeAsc(monday, sunday)
                .stream()
                .filter(p -> p.getRecipeId() != null)
                .toList();

        if (plans.isEmpty()) {
            return new MealDtos.SyncShoppingResponse(monday, apply, 0, 0, 0, 0, List.of());
        }

        Set<Long> recipeIds = plans.stream().map(MealPlan::getRecipeId).collect(Collectors.toSet());
        Map<Long, Recipe> recipes = recipeRepository.findAllById(recipeIds).stream()
                .collect(Collectors.toMap(Recipe::getId, Function.identity()));
        Map<Long, List<RecipeIngredient>> ingByRecipe = ingredientRepository
                .findByRecipeIdInOrderByIdAsc(recipeIds)
                .stream()
                .collect(Collectors.groupingBy(RecipeIngredient::getRecipeId));

        // Aggregate required quantities across all planned meals in the week
        Map<String, AggregatedNeed> aggregated = new LinkedHashMap<>();
        for (MealPlan plan : plans) {
            Recipe r = recipes.get(plan.getRecipeId());
            if (r == null) continue;
            BigDecimal scale = BigDecimal.valueOf(plan.getServings())
                    .divide(BigDecimal.valueOf(Math.max(1, r.getServings())), 4, RoundingMode.HALF_UP);

            for (RecipeIngredient ing : ingByRecipe.getOrDefault(r.getId(), List.of())) {
                BigDecimal needed = ing.getQuantity().multiply(scale).setScale(2, RoundingMode.CEILING);
                String key = ing.getProductId() != null
                        ? "P:" + ing.getProductId()
                        : "N:" + ing.getName().trim().toLowerCase(Locale.ROOT) + "|" + ing.getUnit().trim().toLowerCase(Locale.ROOT);
                AggregatedNeed acc = aggregated.computeIfAbsent(
                        key,
                        k -> new AggregatedNeed(ing.getProductId(), ing.getName().trim(), ing.getUnit().trim())
                );
                acc.required = acc.required.add(needed);
            }
        }

        // Load linked inventory products
        Set<Long> productIds = aggregated.values().stream()
                .map(a -> a.productId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, Product> products = productIds.isEmpty()
                ? Map.of()
                : productRepository.findAllById(productIds).stream()
                        .collect(Collectors.toMap(Product::getId, Function.identity()));

        // Load existing open shopping items to prevent duplicates
        List<ShoppingListItem> openShopping = shoppingRepository.findAllByOrderByCheckedAscCategoryAscCreatedAtDesc()
                .stream()
                .filter(i -> !i.isChecked())
                .toList();
        Map<Long, ShoppingListItem> openByProduct = new HashMap<>();
        Map<String, ShoppingListItem> openByName = new HashMap<>();
        for (ShoppingListItem item : openShopping) {
            if (item.getProductId() != null) {
                openByProduct.putIfAbsent(item.getProductId(), item);
            }
            openByName.putIfAbsent(item.getName().trim().toLowerCase(Locale.ROOT), item);
        }

        int addedCount = 0;
        int updatedCount = 0;
        int alreadyCount = 0;
        List<MealDtos.SyncShoppingItem> resultItems = new ArrayList<>();

        for (AggregatedNeed need : aggregated.values()) {
            Product product = need.productId != null ? products.get(need.productId) : null;
            BigDecimal inStock = product != null ? product.getCurrentQuantity() : BigDecimal.ZERO;
            BigDecimal missing = need.required.subtract(inStock).setScale(2, RoundingMode.CEILING);
            if (missing.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            String displayName = product != null ? product.getName() : need.name;
            String unit = product != null ? product.getUnit() : need.unit;
            ProductCategory category = product != null ? product.getCategory() : ProductCategory.DESPENSA;

            ShoppingListItem existing = need.productId != null
                    ? openByProduct.get(need.productId)
                    : openByName.get(displayName.trim().toLowerCase(Locale.ROOT));

            String status;
            if (existing != null) {
                if (existing.getQuantity().compareTo(missing) < 0) {
                    status = apply ? "UPDATED" : "WOULD_UPDATE";
                    updatedCount++;
                    if (apply) {
                        existing.setQuantity(missing);
                        shoppingRepository.save(existing);
                    }
                } else {
                    status = "ALREADY_IN_LIST";
                    alreadyCount++;
                }
            } else {
                status = apply ? "ADDED" : "MISSING";
                addedCount++;
                if (apply) {
                    ShoppingListItem newItem = new ShoppingListItem();
                    newItem.setProductId(product != null ? product.getId() : null);
                    newItem.setName(displayName);
                    newItem.setQuantity(missing);
                    newItem.setUnit(unit);
                    newItem.setCategory(category);
                    newItem.setSource(ShoppingItemSource.MEAL_PLAN);
                    newItem.setAddedBy(actorUserId);
                    ShoppingListItem saved = shoppingRepository.save(newItem);
                    if (saved.getProductId() != null) {
                        openByProduct.put(saved.getProductId(), saved);
                    }
                    openByName.put(saved.getName().trim().toLowerCase(Locale.ROOT), saved);
                }
            }

            resultItems.add(new MealDtos.SyncShoppingItem(
                    product != null ? product.getId() : null,
                    displayName,
                    need.required,
                    inStock,
                    missing,
                    unit,
                    category.name(),
                    status
            ));
        }

        return new MealDtos.SyncShoppingResponse(
                monday,
                apply,
                plans.size(),
                addedCount,
                updatedCount,
                alreadyCount,
                resultItems
        );
    }

    // ---- Internal Helpers ----

    private void applyRecipe(Recipe r, MealDtos.SaveRecipeRequest req) {
        r.setName(req.name().trim());
        r.setDescription(trimToNull(req.description()));
        r.setServings(req.servings() != null ? req.servings() : 7);
        r.setPrepMinutes(req.prepMinutes());
        r.setInstructions(trimToNull(req.instructions()));
        r.setTags(trimToNull(req.tags()));
    }

    private void saveIngredients(Long recipeId, List<MealDtos.SaveIngredientRequest> ingredients) {
        if (ingredients == null || ingredients.isEmpty()) return;
        for (MealDtos.SaveIngredientRequest ing : ingredients) {
            RecipeIngredient entity = new RecipeIngredient();
            entity.setRecipeId(recipeId);
            if (ing.productId() != null) {
                Product p = productRepository.findById(ing.productId()).orElse(null);
                entity.setProductId(p != null ? p.getId() : null);
                entity.setName(ing.name().trim().isEmpty() && p != null ? p.getName() : ing.name().trim());
                entity.setUnit(trimToNull(ing.unit()) != null ? ing.unit().trim() : (p != null ? p.getUnit() : "pzas"));
            } else {
                entity.setProductId(null);
                entity.setName(ing.name().trim());
                entity.setUnit(trimToNull(ing.unit()) != null ? ing.unit().trim() : "pzas");
            }
            entity.setQuantity(ing.quantity());
            entity.setNotes(trimToNull(ing.notes()));
            ingredientRepository.save(entity);
        }
    }

    private MealDtos.RecipeResponse toRecipeResponse(
            Recipe r,
            List<RecipeIngredient> ings,
            Map<Long, Product> products
    ) {
        int linkedCount = 0;
        int missingCount = 0;
        List<MealDtos.IngredientResponse> ingResponses = new ArrayList<>(ings.size());

        for (RecipeIngredient ing : ings) {
            Product p = ing.getProductId() != null ? products.get(ing.getProductId()) : null;
            BigDecimal currentStock = null;
            Boolean inStock = null;
            BigDecimal missing = BigDecimal.ZERO;

            if (p != null) {
                linkedCount++;
                currentStock = p.getCurrentQuantity();
                BigDecimal diff = ing.getQuantity().subtract(currentStock);
                if (diff.compareTo(BigDecimal.ZERO) <= 0) {
                    inStock = true;
                } else {
                    inStock = false;
                    missing = diff.setScale(2, RoundingMode.CEILING);
                    missingCount++;
                }
            }

            ingResponses.add(new MealDtos.IngredientResponse(
                    ing.getId(),
                    p != null ? p.getId() : null,
                    p != null ? p.getName() : null,
                    ing.getName(),
                    ing.getQuantity(),
                    ing.getUnit(),
                    ing.getNotes(),
                    currentStock,
                    inStock,
                    missing
            ));
        }

        boolean canCookNow = linkedCount > 0 && missingCount == 0;

        return new MealDtos.RecipeResponse(
                r.getId(),
                r.getName(),
                r.getDescription(),
                r.getServings(),
                r.getPrepMinutes(),
                r.getInstructions(),
                r.getTags(),
                ingResponses,
                linkedCount,
                missingCount,
                canCookNow
        );
    }

    private MealDtos.MealSlotResponse toSlotResponse(
            MealPlan plan,
            Map<Long, Recipe> recipes,
            Map<Long, User> users
    ) {
        if (plan == null) return null;
        Recipe r = plan.getRecipeId() != null ? recipes.get(plan.getRecipeId()) : null;
        User cook = plan.getCookUserId() != null ? users.get(plan.getCookUserId()) : null;
        String recipeName = r != null ? r.getName() : null;
        String displayTitle = recipeName != null ? recipeName : plan.getCustomTitle();
        return new MealDtos.MealSlotResponse(
                plan.getId(),
                plan.getPlanDate(),
                plan.getMealType(),
                plan.getRecipeId(),
                recipeName,
                plan.getCustomTitle(),
                displayTitle,
                plan.getServings(),
                cook != null ? new TaskDtos.UserRef(cook.getId(), cook.getName(), cook.getAvatarColor(), cook.getAvatarInitials()) : null,
                plan.getNotes()
        );
    }

    private String trimToNull(String val) {
        if (val == null) return null;
        String t = val.trim();
        return t.isEmpty() ? null : t;
    }

    private static final class AggregatedNeed {
        final Long productId;
        final String name;
        final String unit;
        BigDecimal required = BigDecimal.ZERO;

        AggregatedNeed(Long productId, String name, String unit) {
            this.productId = productId;
            this.name = name;
            this.unit = unit;
        }
    }
}
