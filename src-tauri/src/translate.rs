pub fn convert_script(text: &str, to: &str) -> String {
    let target = match to {
        "hant" | "zh-hant" | "traditional" => zhconv::Variant::ZhTW,
        _ => zhconv::Variant::ZhCN,
    };
    zhconv::zhconv(text, target)
}
