package com.casahub.meal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface RecipeIngredientRepository extends JpaRepository<RecipeIngredient, Long> {
    List<RecipeIngredient> findByRecipeIdOrderByIdAsc(Long recipeId);
    List<RecipeIngredient> findByRecipeIdInOrderByIdAsc(Collection<Long> recipeIds);
    void deleteByRecipeId(Long recipeId);
}
