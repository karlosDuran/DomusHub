package com.casahub.meal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface MealPlanRepository extends JpaRepository<MealPlan, Long> {
    List<MealPlan> findByPlanDateBetweenOrderByPlanDateAscMealTypeAsc(LocalDate start, LocalDate end);
    Optional<MealPlan> findByPlanDateAndMealType(LocalDate planDate, MealType mealType);
    void deleteByPlanDateAndMealType(LocalDate planDate, MealType mealType);
}
