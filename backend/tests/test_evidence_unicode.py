"""Unicode-safe UTF-16 evidence verification tests."""

from app.utils.evidence import (
    check_semantic_support,
    locate_and_verify_quote,
    py_index_to_utf16_offset,
    utf16_slice,
)


def test_ascii_and_multiline_exact_offset():
    raw = "Line one.\nWe need a booking calendar with reminders.\nLine three."
    quote = "booking calendar with reminders"
    res = locate_and_verify_quote(raw, quote, "Booking calendar", "Calendar with reminders")
    assert res is not None
    assert utf16_slice(raw, res.start_utf16, res.end_utf16) == quote
    assert res.support_check == "supported"


def test_emoji_surrogate_pair_utf16_offsets():
    # Emoji 🎂 and 🚀 each occupy 1 Python code point but 2 JS UTF-16 code units!
    raw = "🎂🚀 We need a cake menu catalogue with prices."
    quote = "cake menu catalogue with prices"
    py_idx = raw.index(quote)
    expected_utf16_start = py_idx + 2  # +1 extra unit per emoji
    res = locate_and_verify_quote(raw, quote, "Cake menu catalogue", "Displays prices")
    assert res is not None
    assert res.start_utf16 == expected_utf16_start
    assert py_index_to_utf16_offset(raw, py_idx) == expected_utf16_start
    assert utf16_slice(raw, res.start_utf16, res.end_utf16) == quote


def test_tamil_and_mixed_language_with_emoji():
    raw = "🎂 எங்களுக்கு ஒரு அழகான online sweets shop இணையதளம் வேண்டும். விரைவில் launch பண்ணனும்."
    quote = "online sweets shop இணையதளம் வேண்டும்"
    res = locate_and_verify_quote(raw, quote, "Online sweets shop website", "இணையதளம் வேண்டும் for sweets shop")
    assert res is not None
    assert utf16_slice(raw, res.start_utf16, res.end_utf16) == quote
    assert res.start_utf16 == len(raw[: raw.index(quote)].encode("utf-16-le")) // 2


def test_repeated_quotation_context_disambiguation():
    raw = (
        "Admin panel must be fast for staff reports. "
        "Meanwhile the public store checkout must be fast on mobile phones."
    )
    res_checkout = locate_and_verify_quote(
        raw,
        "fast",
        "Fast mobile checkout",
        "Checkout speed on mobile phones",
        context_hint="checkout must be fast",
    )
    assert res_checkout is not None
    assert res_checkout.py_start > raw.index("checkout") - 15
    assert utf16_slice(raw, res_checkout.start_utf16, res_checkout.end_utf16) == "fast"
    assert res_checkout.support_check == "supported"


def test_repeated_quotation_without_context_flagged_ambiguous():
    raw = "Section A: simple layout. Section B: simple layout."
    res = locate_and_verify_quote(raw, "simple layout", "Layout style", "Design")
    assert res is not None
    assert res.support_check == "ambiguous_repeat"


def test_fabricated_quote_rejected():
    raw = "We need a simple portfolio site with three project pages."
    res = locate_and_verify_quote(raw, "Stripe payment integration with webhooks", "Payments", "Stripe")
    assert res is None


def test_semantic_support_flags_unrelated_existing_quote():
    # Quote EXISTS verbatim, but has zero overlap with the claimed requirement!
    support = check_semantic_support(
        quote="bakery address and opening hours",
        title="Cryptocurrency wallet integration",
        description="Accept Bitcoin and Ethereum payments at checkout.",
    )
    assert support == "weak_lexical_match"
