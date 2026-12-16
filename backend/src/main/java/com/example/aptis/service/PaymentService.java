package com.example.aptis.service;

import com.example.aptis.dto.PaymentDtos;
import com.example.aptis.entity.PaymentOrder;
import com.example.aptis.entity.Question;
import com.example.aptis.entity.User;
import com.example.aptis.enums.PaymentStatus;
import com.example.aptis.exception.ResourceNotFoundException;
import com.example.aptis.repository.PaymentOrderRepository;
import com.example.aptis.repository.QuestionRepository;
import com.example.aptis.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class PaymentService {
    private static final Pattern PAYMENT_CODE_PATTERN = Pattern.compile("APTIS[A-Z0-9]{7,32}");

    private final PaymentOrderRepository paymentOrders;
    private final UserRepository users;
    private final QuestionRepository questions;
    private final DiscountService discountService;
    private final ReferralService referrals;
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;
    @Transactional(readOnly=true)
    public DiscountService.Quote quote(String email, Integer days, String code) {
        String normalized = DiscountService.normalize(code);
        if (!normalized.startsWith("REF")) return discountService.quote(days, code);
        referrals.validate(email, normalized);
        var original = discountService.quote(days, null);
        int amount = original.amount() - (int) ((long) original.amount() * ReferralService.DISCOUNT_PERCENT / 100);
        return new DiscountService.Quote(original.amount(), original.amount()-amount, amount, normalized);
    }


    @Value("${app.payment.bank-id}")
    private String bankId;

    @Value("${app.payment.account-no}")
    private String accountNo;

    @Value("${app.payment.account-name}")
    private String accountName;

    @Value("${app.payment.sepay-webhook-token:}")
    private String sepayWebhookToken;

    @Value("${app.subscription.free-trial-days:0}")
    private int freeTrialDays;

    @Transactional
    public PaymentDtos.PaymentResponse createRenewalPayment(String email,
            PaymentDtos.CreateRenewalPaymentRequest request) {
        String code = DiscountService.normalize(request.discountCode());
        var quote = code.isEmpty() || code.startsWith("REF")
                ? quote(email, request.days(), code)
                : discountService.reserve(request.days(), code);
        int expectedAmount = quote.amount();
        if (!Integer.valueOf(expectedAmount).equals(request.amount())) {
            throw new IllegalArgumentException("Renewal price has changed. Please reload the page.");
        }
        User user = users.findByEmailAndDeletedAtIsNull(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Long referrerId = null;
        if (quote.discountCode() != null && quote.discountCode().startsWith("REF")) {
            user = users.findByIdForUpdate(user.getId()).orElseThrow();
            entityManager.refresh(user);
            referrerId = referrals.validate(email, quote.discountCode()).getId();
            var pending = paymentOrders.findByUserIdAndReferrerIdIsNotNullAndStatus(user.getId(), PaymentStatus.PENDING);
            if (!pending.isEmpty()) {
                PaymentOrder existing = pending.get(0);
                if (existing.getDays().equals(request.days()) && existing.getReferrerId().equals(referrerId)
                        && existing.getAmount().equals(expectedAmount)) return response(existing);
                throw new IllegalArgumentException("Bạn đã có đơn giới thiệu đang chờ thanh toán. Vui lòng hoàn tất đơn trước.");
            }
        }
        PaymentOrder order = new PaymentOrder();
        order.setUser(user);
        order.setPackageLabel(request.packageLabel());
        order.setDays(request.days());
        order.setAmount(expectedAmount);
        order.setOriginalAmount(quote.originalAmount());
        order.setDiscountCode(quote.discountCode());
        order.setReferrerId(referrerId);
        order.setPaymentCode(generatePaymentCode(user));
        order.setStatus(PaymentStatus.PENDING);
        return response(paymentOrders.save(order));
    }

    @Transactional(readOnly = true)
    public PaymentDtos.PaymentResponse status(String email, String paymentCode) {
        PaymentOrder order = paymentOrders.findByPaymentCode(paymentCode)
                .orElseThrow(() -> new ResourceNotFoundException("Payment order not found"));
        if (!order.getUser().getEmail().equalsIgnoreCase(email)) {
            throw new IllegalArgumentException("Payment order does not belong to this user");
        }
        return response(order);
    }

    @Transactional(readOnly = true)
    public List<PaymentDtos.PaymentResponse> myPayments(String email) {
        return paymentOrders.findByUserEmailOrderByCreatedAtDesc(email).stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    public List<PaymentDtos.PaymentResponse> paidPayments() {
        return paymentOrders.findByStatusOrderByCreatedAtDesc(PaymentStatus.PAID).stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    public PaymentDtos.RevenueSummary revenueSummary() {
        List<PaymentOrder> paid = paymentOrders.findByStatusOrderByCreatedAtDesc(PaymentStatus.PAID);
        LocalDateTime now = LocalDateTime.now();
        long total = paid.stream().mapToLong(PaymentOrder::getAmount).sum();
        long month = paid.stream()
                .filter(order -> order.getPaidAt() != null)
                .filter(order -> order.getPaidAt().getMonth() == now.getMonth()
                        && order.getPaidAt().getYear() == now.getYear())
                .mapToLong(PaymentOrder::getAmount)
                .sum();
        Set<String> customers = paid.stream().map(order -> order.getUser().getEmail()).collect(Collectors.toSet());
        return new PaymentDtos.RevenueSummary(total, month, paid.size(), customers.size());
    }

    @Transactional(readOnly = true)
    public PaymentDtos.SubscriptionResponse subscription(String email) {
        User user = users.findByEmailAndDeletedAtIsNull(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        LocalDateTime expiresAt = effectiveAccessExpiresAt(user);
        boolean active = expiresAt != null && expiresAt.isAfter(LocalDateTime.now());
        boolean proActive = user.getProExpiresAt() != null && user.getProExpiresAt().isAfter(LocalDateTime.now());
        long daysLeft = active ? java.time.temporal.ChronoUnit.DAYS.between(LocalDateTime.now(), expiresAt) + 1 : 0;
        return new PaymentDtos.SubscriptionResponse(active, proActive, expiresAt, daysLeft);
    }

    @Transactional(readOnly = true)
    public boolean hasActiveAccess(String email) {
        return users.findByEmailAndDeletedAtIsNull(email)
                .map(user -> {
                    LocalDateTime expiresAt = effectiveAccessExpiresAt(user);
                    return expiresAt != null && expiresAt.isAfter(LocalDateTime.now());
                })
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public boolean hasProAccess(String email) {
        return users.findByEmailAndDeletedAtIsNull(email)
                .map(user -> user.getProExpiresAt() != null && user.getProExpiresAt().isAfter(LocalDateTime.now()))
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public boolean canAccessQuestions(String email, Long testId) {
        return testId != null && canAccessTest(email, testId);
    }

    @Transactional(readOnly = true)
    public boolean canAccessQuestion(String email, Long questionId) {
        return questions.findById(questionId)
                .filter(question -> !question.isDraft())
                .map(Question::getTest)
                .map(test -> test.getId())
                .map(testId -> canAccessTest(email, testId))
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public boolean canAccessTest(String email, Long testId) {
        User user = users.findByEmailAndDeletedAtIsNull(email).orElse(null);
        if (user == null) {
            return false;
        }
        if (user.getProExpiresAt() != null && user.getProExpiresAt().isAfter(LocalDateTime.now())) {
            return true;
        }

        return false;
    }

    @Transactional
    public PaymentDtos.SepayWebhookResponse handleSepayWebhook(PaymentDtos.SepayWebhookRequest request,
            String authorizationHeader, String sepayTokenHeader, String webhookTokenHeader) {
        validateWebhookToken(authorizationHeader, sepayTokenHeader, webhookTokenHeader);
        if (!isIncomingMoney(firstText(request.transferType(), request.type()))) {
            return webhookResponse(false, "Ignored non incoming transaction", null, null, null);
        }

        String text = concatTexts(
                request.content(),
                request.description(),
                request.transferContent(),
                request.transactionContent(),
                request.addInfo(),
                request.remark(),
                request.code(),
                request.referenceCode());
        String paymentCode = resolvePaymentCode(request, text);
        if (paymentCode == null) {
            return webhookResponse(false, "Webhook received but no Aptis payment code matched", null,
                    firstPositive(request.transferAmount(), request.amount(), request.value(), request.money()), null);
        }

        PaymentOrder order = paymentOrders.findByPaymentCodeForUpdate(paymentCode).orElse(null);
        if (order == null) {
            return webhookResponse(false, "Webhook received but payment order was not found", paymentCode,
                    firstPositive(request.transferAmount(), request.amount(), request.value(), request.money()), null);
        }

        if (order.getStatus() == PaymentStatus.PAID) {
            return webhookResponse(true, "Payment order was already paid", paymentCode,
                    firstPositive(request.transferAmount(), request.amount(), request.value(), request.money()),
                    response(order));
        }

        Integer receivedAmount = firstPositive(request.transferAmount(), request.amount(), request.value(),
                request.money());
        if (receivedAmount == null || receivedAmount < order.getAmount()) {
            return webhookResponse(false, "Webhook received but transfer amount is not enough", paymentCode,
                    receivedAmount, null);
        }

        order.setStatus(PaymentStatus.PAID);
        order.setPaidAt(LocalDateTime.now());
        order.setSepayTransactionId(firstText(request.id(), request.transactionId(), request.referenceCode()));
        order.setSepayReferenceCode(firstText(request.referenceCode(), request.code()));
        order.setSepayContent(text);
        Long buyerId = order.getUser().getId();
        Long referrerId = order.getReferrerId();
        User referrer = null;
        if (referrerId != null && referrerId < buyerId) {
            referrer = users.findByIdForUpdate(referrerId).orElseThrow();
        }
        User payingUser = users.findByIdForUpdate(buyerId).orElseThrow();
        if (referrerId != null && referrer == null) referrer = users.findByIdForUpdate(referrerId).orElseThrow();
        if (referrer != null && !Boolean.TRUE.equals(order.getReferralRewarded())) {
            if (payingUser.getReferredByUserId() == null) payingUser.setReferredByUserId(referrerId);
            referrals.creditCommission(order, referrer);
            order.setReferralRewarded(true);
        }
        extendUserSubscription(payingUser, order.getDays());
        return webhookResponse(true, "Payment confirmed and subscription extended", paymentCode, receivedAmount,
                response(paymentOrders.save(order)));
    }

    private void extendUserSubscription(User user, int days) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime activeAccess = effectiveAccessExpiresAt(user);
        LocalDateTime base = activeAccess != null && activeAccess.isAfter(now) ? activeAccess : now;
        user.setProExpiresAt(base.plusDays(days));
        users.save(user);
    }

    private LocalDateTime effectiveAccessExpiresAt(User user) {
        LocalDateTime trialExpiresAt = freeTrialDays > 0 && user.getCreatedAt() != null
                ? user.getCreatedAt().plusDays(freeTrialDays)
                : null;
        LocalDateTime proExpiresAt = user.getProExpiresAt();

        if (trialExpiresAt == null)
            return proExpiresAt;
        if (proExpiresAt == null)
            return trialExpiresAt;
        return proExpiresAt.isAfter(trialExpiresAt) ? proExpiresAt : trialExpiresAt;
    }

    private String resolvePaymentCode(PaymentDtos.SepayWebhookRequest request, String text) {
        String directCode = firstText(request.code(), request.addInfo());
        // Resolve using scalar queries: preloading an order here would cache its
        // PENDING state before the lock and allow a duplicate callback to extend twice.
        if (directCode != null && paymentOrders.existsByPaymentCode(directCode.toUpperCase(Locale.ROOT))) {
            return directCode.toUpperCase(Locale.ROOT);
        }

        Matcher matcher = PAYMENT_CODE_PATTERN.matcher(text);
        while (matcher.find()) {
            if (paymentOrders.existsByPaymentCode(matcher.group())) {
                return matcher.group();
            }
        }

        String normalizedText = normalizePaymentText(text);
        return paymentOrders.findPaymentCodesByStatus(PaymentStatus.PENDING).stream()
                .filter(code -> !normalizePaymentText(code).isBlank())
                .filter(code -> normalizedText.contains(normalizePaymentText(code)))
                .findFirst()
                .orElse(null);
    }

    private String normalizePaymentText(String value) {
        if (value == null)
            return "";
        return value.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
    }

    private PaymentDtos.SepayWebhookResponse webhookResponse(boolean matched, String message, String paymentCode,
            Integer receivedAmount, PaymentDtos.PaymentResponse payment) {
        return new PaymentDtos.SepayWebhookResponse(true, matched, message, paymentCode, receivedAmount, payment);
    }

    private void validateWebhookToken(String authorizationHeader, String sepayTokenHeader, String webhookTokenHeader) {
        String expectedToken = sepayWebhookToken == null ? "" : sepayWebhookToken.trim();
        if (expectedToken.isBlank() || expectedToken.equalsIgnoreCase("dev-sepay-token-change-me")) {
            throw new org.springframework.security.access.AccessDeniedException("SePay webhook token is not configured");
        }

        String bearer = authorizationHeader == null ? "" : authorizationHeader.trim();
        String rawToken = sepayTokenHeader == null ? "" : sepayTokenHeader.trim();
        String webhookToken = webhookTokenHeader == null ? "" : webhookTokenHeader.trim();
        if (!bearer.equals("Apikey " + expectedToken)
                && !bearer.equals("Bearer " + expectedToken) && !rawToken.equals(expectedToken)
                && !webhookToken.equals(expectedToken)) {
            throw new IllegalArgumentException("Invalid SePay webhook token");
        }
    }

    private String concatTexts(String... values) {
        StringBuilder builder = new StringBuilder();
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                builder.append(' ').append(value.trim());
            }
        }
        return builder.toString().toUpperCase(Locale.ROOT);
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value.trim();
            }
        }
        return null;
    }

    private Integer firstPositive(Integer... values) {
        for (Integer value : values) {
            if (value != null && value > 0) {
                return value;
            }
        }
        return null;
    }

    private boolean isIncomingMoney(String transferType) {
        if (transferType == null || transferType.isBlank())
            return true;
        String value = transferType.toLowerCase(Locale.ROOT);
        return value.contains("in") || value.contains("vao") || value.contains("credit");
    }

    private String generatePaymentCode(User user) {
        String userCode = String.valueOf(user.getId() == null ? Math.abs(user.getEmail().hashCode()) : user.getId());
        return ("APTIS" + userCode + UUID.randomUUID().toString().replace("-", "").substring(0, 6))
                .toUpperCase(Locale.ROOT);
    }

    private PaymentDtos.PaymentResponse response(PaymentOrder order) {
        String qrUrl = UriComponentsBuilder
                .fromUriString("https://img.vietqr.io/image/{bank}-{account}-qr_only.png")
                .queryParam("amount", order.getAmount())
                .queryParam("addInfo", order.getPaymentCode())
                .queryParam("accountName", accountName)
                .buildAndExpand(bankId, accountNo)
                .toUriString();
        return new PaymentDtos.PaymentResponse(
                order.getId(),
                order.getUser().getEmail(),
                order.getUser().getFullName(),
                order.getPackageLabel(),
                order.getDays(),
                order.getAmount(),
                order.getPaymentCode(),
                order.getStatus(),
                bankId,
                accountNo,
                accountName,
                qrUrl,
                order.getCreatedAt(),
                order.getPaidAt());
    }
}
