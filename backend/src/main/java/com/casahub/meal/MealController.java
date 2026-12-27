package com.casahub.meal;

import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
public class MealController {

    private final MealService mealService;

    public MealController(MealService mealService) {
        this.mealService = mealService;
    }

    @GetMapping("/api/recipes")
    public List<MealDtos.RecipeResponse> listRecipes(
            @RequestParam(required = false) Boolean cookableOnly,
            @RequestParam(required = false) String search
    ) {
        return mealService.listRecipes(cookableOnly, search);
    }

    @GetMapping("/api/recipes/{id}")
    public MealDtos.RecipeResponse getRecipe(@PathVariable Long id) {
        return mealService.getRecipe(id);
    }

    @PostMapping("/api/recipes")
    public ResponseEntity<MealDtos.RecipeResponse> createRecipe(
            @Valid @RequestBody MealDtos.SaveRecipeRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Long actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.status(HttpStatus.CREATED).body(mealService.createRecipe(req, actorId));
    }

    @PutMapping("/api/recipes/{id}")
    public MealDtos.RecipeResponse updateRecipe(
            @PathVariable Long id,
            @Valid @RequestBody MealDtos.SaveRecipeRequest req
    ) {
        return mealService.updateRecipe(id, req);
    }

    @DeleteMapping("/api/recipes/{id}")
    public ResponseEntity<Void> deleteRecipe(@PathVariable Long id) {
        mealService.deleteRecipe(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/meals/week/{mondayDate}")
    public MealDtos.WeekPlanResponse getWeekPlan(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate mondayDate
    ) {
        return mealService.getWeekPlan(mondayDate);
    }

    @PutMapping("/api/meals/week/{mondayDate}")
    public MealDtos.WeekPlanResponse saveWeekPlan(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate mondayDate,
            @Valid @RequestBody MealDtos.SaveWeekPlanRequest req
    ) {
        return mealService.saveWeekPlan(mondayDate, req);
    }

    @PostMapping("/api/meals/week/{mondayDate}/sync-shopping")
    public MealDtos.SyncShoppingResponse syncWeekToShopping(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate mondayDate,
            @RequestParam(defaultValue = "false") boolean apply,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Long actorId = principal != null ? principal.getId() : null;
        return mealService.syncWeekToShopping(mondayDate, apply, actorId);
    }
}
