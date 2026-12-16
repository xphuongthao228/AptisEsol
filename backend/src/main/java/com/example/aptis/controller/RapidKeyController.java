package com.example.aptis.controller;

import com.example.aptis.dto.ApiResponse;
import com.example.aptis.dto.CoreDtos;
import com.example.aptis.service.CoreService;
import com.example.aptis.service.PaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/rapid-keys")
@RequiredArgsConstructor
public class RapidKeyController {
    private final CoreService service;
    private final PaymentService paymentService;

    @GetMapping
    public ApiResponse<List<CoreDtos.PredictionResponse>> published(Authentication auth) {
        if (auth.getAuthorities().stream().noneMatch(role -> "ROLE_ADMIN".equals(role.getAuthority()))
                && !paymentService.hasProAccess(auth.getName())) {
            throw new AccessDeniedException("Luyện Key cấp tốc yêu cầu tài khoản Pro còn hạn");
        }
        return ApiResponse.ok(service.predictions(null, true, true));
    }

    @GetMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<List<CoreDtos.PredictionResponse>> all() {
        return ApiResponse.ok(service.predictions(null, false, true));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<CoreDtos.PredictionResponse> create(@Valid @RequestBody CoreDtos.PredictionRequest request) {
        return ApiResponse.ok(service.savePrediction(request, true));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<CoreDtos.PredictionResponse> update(@PathVariable Long id, @Valid @RequestBody CoreDtos.PredictionRequest request) {
        return ApiResponse.ok(service.updatePrediction(id, request, true));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        service.deletePrediction(id, true);
        return ApiResponse.message("Deleted", null);
    }
}
