#!/usr/bin/env python3
"""English–Vietnamese dictionary entries, heavy on industrial automation."""

from __future__ import annotations

from collections import OrderedDict

Entry = tuple[str, list[str], list[tuple[str, str]]]


def _add(
    bag: OrderedDict[str, list[str]],
    en: str,
    senses: list[str],
    *aliases: str,
) -> None:
    key = " ".join(en.split())
    if not key:
        return
    cleaned = []
    seen: set[str] = set()
    for s in senses:
        s = " ".join(s.split())
        if s and s.lower() not in seen:
            seen.add(s.lower())
            cleaned.append(s)
    if not cleaned:
        return
    low = key.lower()
    if low not in bag:
        bag[low] = [key, *cleaned]
    else:
        for s in cleaned:
            if s.lower() not in {x.lower() for x in bag[low][1:]}:
                bag[low].append(s)
        # Prefer typical industrial casing (PLC, I/O) over lowercase.
        if key.isupper() or any(c in key for c in "/-"):
            bag[low][0] = key
    for a in aliases:
        _add(bag, a, cleaned)


def _bag_to_entries(
    bag: OrderedDict[str, list[str]],
    examples: dict[str, list[tuple[str, str]]] | None = None,
) -> list[Entry]:
    examples = examples or {}
    out: list[Entry] = []
    for low, row in bag.items():
        head, senses = row[0], row[1:]
        out.append((head, senses, examples.get(low, [])))
    return out


EXAMPLES: dict[str, list[tuple[str, str]]] = {
    "plc": [
        (
            "The PLC scans digital inputs every cycle.",
            "PLC quét ngõ vào số mỗi chu kỳ.",
        )
    ],
    "scada": [
        (
            "Operators monitor the plant from the SCADA server.",
            "Vận hành giám sát nhà máy từ máy chủ SCADA.",
        )
    ],
    "pid": [
        (
            "Tune the PID loop before putting it in auto.",
            "Hiệu chỉnh vòng PID trước khi chuyển sang tự động.",
        )
    ],
    "vfd": [
        (
            "The VFD ramps the motor up to 50 Hz.",
            "Biến tần tăng tốc động cơ lên 50 Hz.",
        )
    ],
    "hmi": [
        (
            "Press the start button on the HMI.",
            "Nhấn nút start trên màn hình HMI.",
        )
    ],
    "modbus": [
        (
            "Read holding registers 40001–40010 over Modbus TCP.",
            "Đọc holding register 40001–40010 qua Modbus TCP.",
        )
    ],
    "encoder": [
        (
            "The servo drive lost encoder feedback.",
            "Servo drive mất phản hồi encoder.",
        )
    ],
    "4-20 ma": [
        (
            "A broken wire makes the 4-20 mA loop drop below 4 mA.",
            "Đứt dây làm vòng 4-20 mA tụt dưới 4 mA.",
        )
    ],
    "e-stop": [
        (
            "Reset the E-stop and acknowledge the alarm.",
            "Nhả E-stop rồi xác nhận báo động.",
        )
    ],
    "opc ua": [
        (
            "The MES reads tags from the PLC through OPC UA.",
            "MES đọc tag từ PLC qua OPC UA.",
        )
    ],
}


def _explicit(bag: OrderedDict[str, list[str]]) -> None:
    a = lambda *args, **kwargs: _add(bag, *args, **kwargs)

    # --- Control systems ---
    a("PLC", ["bộ điều khiển logic khả trình", "Programmable Logic Controller"], "programmable logic controller")
    a("PAC", ["bộ điều khiển tự động hóa khả trình", "Programmable Automation Controller"], "programmable automation controller")
    a("DCS", ["hệ thống điều khiển phân tán", "Distributed Control System"], "distributed control system")
    a("SCADA", ["hệ thống giám sát điều khiển và thu thập dữ liệu", "Supervisory Control and Data Acquisition"], "supervisory control and data acquisition")
    a("HMI", ["giao diện người-máy", "màn hình vận hành"], "human-machine interface", "human machine interface", "operator panel", "operator interface")
    a("MMI", ["giao diện người-máy"], "man-machine interface")
    a("MES", ["hệ thống điều hành sản xuất", "Manufacturing Execution System"], "manufacturing execution system")
    a("MOM", ["quản lý vận hành sản xuất", "Manufacturing Operations Management"], "manufacturing operations management")
    a("ERP", ["hoạch định nguồn lực doanh nghiệp"], "enterprise resource planning")
    a("WMS", ["hệ thống quản lý kho"], "warehouse management system")
    a("CMMS", ["hệ thống quản lý bảo trì"], "computerized maintenance management system")
    a("historian", ["máy chủ lưu sử liệu", "phần mềm historian"])
    a("batch control", ["điều khiển mẻ", "điều khiển batch theo ISA-88"])
    a("ISA-88", ["tiêu chuẩn điều khiển batch (S88)"])
    a("ISA-95", ["tiêu chuẩn tích hợp doanh nghiệp–điều khiển (S95)"])
    a("ISA-5.1", ["tiêu chuẩn ký hiệu dụng cụ đo trên P&ID"])
    a("P&ID", ["sơ đồ đường ống và dụng cụ đo"], "piping and instrumentation diagram", "P and ID")
    a("P&ID drawing", ["bản vẽ P&ID"])
    a("loop diagram", ["sơ đồ vòng đo lường", "loop sheet"])
    a("cause and effect", ["ma trận nguyên nhân–kết quả", "C&E matrix"], "cause & effect matrix", "C&E")
    a("functional design specification", ["đặc tả thiết kế chức năng"], "FDS")
    a("control narrative", ["thuyết minh điều khiển", "mô tả logic điều khiển"])
    a("I/O list", ["danh sách tín hiệu I/O"], "IO list")
    a("tag list", ["danh sách tag"])
    a("setpoint", ["giá trị đặt", "SP"], "set point", "SP")
    a("process value", ["giá trị quá trình", "PV"], "PV", "process variable")
    a("manipulated variable", ["biến điều khiển", "MV"], "MV")
    a("control variable", ["biến được điều khiển", "CV"], "CV")
    a("deadband", ["vùng chết", "dải không tác động"])
    a("hysteresis", ["trễ", "hysterezis"])
    a("offset", ["sai lệch dư", "offset"])
    a("windup", ["bão hòa tích phân", "integral windup"], "integral windup")
    a("anti-windup", ["chống bão hòa tích phân"])
    a("cascade control", ["điều khiển cascade", "điều khiển tầng"])
    a("feedforward", ["điều khiển bù nhiễu", "feedforward"])
    a("feedback control", ["điều khiển phản hồi"])
    a("ratio control", ["điều khiển tỷ lệ"])
    a("split range", ["chia dải", "split-range"])
    a("override control", ["điều khiển ưu tiên/ghi đè"])
    a("selective control", ["điều khiển chọn"])
    a("on-off control", ["điều khiển hai vị trí", "điều khiển on-off"])
    a("PWM", ["điều chế độ rộng xung"], "pulse width modulation")
    a("PTO", ["xung ra tốc độ biến thiên (PLC motion)"], "pulse train output")
    a("PWM output", ["ngõ ra PWM"])
    a("closed loop", ["vòng kín"])
    a("open loop", ["vòng hở"])
    a("auto mode", ["chế độ tự động"])
    a("manual mode", ["chế độ bằng tay"])
    a("semiauto", ["chế độ bán tự động"], "semi-automatic")
    a("local mode", ["chế độ tại chỗ"])
    a("remote mode", ["chế độ từ xa"])
    a("recipe", ["công thức sản xuất", "recipe"])
    a("batch", ["mẻ sản xuất"])
    a("lot", ["lô hàng"])
    a("interlock", ["liên động", "điều kiện cho phép"])
    a("permissive", ["điều kiện cho phép"])
    a("sequence", ["chuỗi bước", "trình tự"])
    a("sequencer", ["bộ tuần tự", "khối sequence"])
    a("state machine", ["máy trạng thái"])
    a("watchdog", ["bộ giám sát sống", "watchdog timer"])
    a("scan cycle", ["chu kỳ quét"])
    a("scan time", ["thời gian quét"])
    a("task", ["tác vụ PLC"])
    a("periodic task", ["tác vụ định kỳ"])
    a("continuous task", ["tác vụ liên tục"])
    a("event task", ["tác vụ sự kiện"])
    a("interrupt", ["ngắt"])
    a("ISR", ["chương trình phục vụ ngắt"], "interrupt service routine")
    a("retentive", ["nhớ giá trị khi mất nguồn"])
    a("non-retentive", ["không nhớ khi mất nguồn"])
    a("first scan", ["chu kỳ quét đầu tiên"])
    a("cold start", ["khởi động lạnh"])
    a("warm start", ["khởi động ấm"])
    a("hot start", ["khởi động nóng"])
    a("download", ["nạp chương trình xuống PLC"])
    a("upload", ["đọc chương trình từ PLC"])
    a("go online", ["kết nối online với PLC"])
    a("force", ["ép trạng thái I/O", "force bit"])
    a("override", ["ghi đè"])
    a("simulate", ["mô phỏng"])
    a("commissioning", ["chạy thử", "đưa vào vận hành"])
    a("SAT", ["nghiệm thu tại hiện trường"], "site acceptance test")
    a("FAT", ["nghiệm thu tại xưởng"], "factory acceptance test")
    a("loop check", ["kiểm tra vòng đo"])
    a("punch list", ["danh sách tồn đọng"])
    a("as-built", ["hồ sơ hoàn công"])

    # --- IEC 61131 ---
    a("IEC 61131-3", ["tiêu chuẩn ngôn ngữ lập trình PLC"])
    a("ladder diagram", ["giản đồ ladder", "sơ đồ thang"], "LD", "ladder logic")
    a("function block diagram", ["sơ đồ khối chức năng"], "FBD")
    a("structured text", ["văn bản có cấu trúc"], "ST")
    a("instruction list", ["danh sách lệnh"], "IL")
    a("sequential function chart", ["sơ đồ chức năng tuần tự"], "SFC", "Grafcet")
    a("POU", ["đơn vị tổ chức chương trình"], "program organization unit")
    a("function block", ["khối chức năng"], "FB")
    a("function", ["hàm", "FC"])
    a("program", ["chương trình PLC"])
    a("data block", ["khối dữ liệu"], "DB")
    a("UDT", ["kiểu dữ liệu người dùng"], "user-defined type")
    a("AOI", ["Add-On Instruction (Allen-Bradley)"])
    a("OB", ["organization block (Siemens)"])
    a("OB1", ["khối tổ chức chu kỳ chính (Siemens)"])
    a("OB100", ["khối khởi động (Siemens)"])
    a("OB35", ["khối ngắt thời gian cyclic (Siemens)"])
    a("FC", ["function (Siemens)"])
    a("FB", ["function block (Siemens)"])
    a("instance DB", ["DB thực thể của FB"])
    a("global DB", ["DB toàn cục"])
    a("optimized DB", ["DB tối ưu (không địa chỉ tuyệt đối)"])
    a("retain", ["vùng nhớ retain"])
    a("VAR_INPUT", ["biến đầu vào khối"])
    a("VAR_OUTPUT", ["biến đầu ra khối"])
    a("VAR_IN_OUT", ["biến vào-ra"])
    a("TON", ["timer on-delay", "timer trễ kéo"])
    a("TOF", ["timer off-delay", "timer trễ nhả"])
    a("TP", ["timer xung", "pulse timer"])
    a("TONR", ["timer on-delay có nhớ"])
    a("CTU", ["bộ đếm lên"])
    a("CTD", ["bộ đếm xuống"])
    a("CTUD", ["bộ đếm lên/xuống"])
    a("R_TRIG", ["phát hiện sườn lên"])
    a("F_TRIG", ["phát hiện sườn xuống"])
    a("rising edge", ["sườn lên"])
    a("falling edge", ["sườn xuống"])
    a("one-shot", ["xung một lần"])
    a("latch", ["giữ (set)"])
    a("unlatch", ["nhả (reset)"])
    a("seal-in", ["tự giữ mạch"])
    a("XIC", ["examine if closed (tiếp điểm thường mở)"])
    a("XIO", ["examine if open (tiếp điểm thường đóng)"])
    a("OTE", ["output energize"])
    a("OTL", ["output latch"])
    a("OTU", ["output unlatch"])
    a("JSR", ["nhảy tới subroutine"])
    a("SBR", ["subroutine"])
    a("RET", ["trả về từ subroutine"])
    a("JMP", ["nhảy"])
    a("LBL", ["nhãn"])
    a("MOV", ["chuyển giá trị"])
    a("COP", ["copy mảng"])
    a("CPS", ["copy synchronous"])
    a("FLL", ["fill mảng"])
    a("CPT", ["compute"])
    a("EQU", ["so sánh bằng"])
    a("NEQ", ["so sánh khác"])
    a("GRT", ["lớn hơn"])
    a("LES", ["nhỏ hơn"])
    a("GEQ", ["lớn hơn hoặc bằng"])
    a("LEQ", ["nhỏ hơn hoặc bằng"])
    a("LIM", ["giới hạn"])
    a("MCR", ["master control reset"])
    a("JSRU", ["nhảy subroutine có tham số"])
    a("MSG", ["message instruction (giao tiếp)"])
    a("GSV", ["get system value"])
    a("SSV", ["set system value"])
    a("PID instruction", ["lệnh PID trong PLC"])
    a("SCALE", ["qui đổi thang đo"])
    a("unscale", ["đổi từ engineering unit về raw"])
    a("NORM_X", ["chuẩn hóa giá trị (Siemens)"])
    a("SCALE_X", ["đổi thang (Siemens)"])
    a("TIA Portal", ["phần mềm lập trình Siemens TIA Portal"])
    a("STEP 7", ["phần mềm lập trình Siemens STEP 7"])
    a("WinCC", ["phần mềm HMI/SCADA Siemens WinCC"])
    a("WinCC Unified", ["WinCC Unified"])
    a("Studio 5000", ["phần mềm lập trình Rockwell Studio 5000"])
    a("RSLogix 5000", ["phần mềm RSLogix 5000"])
    a("RSLogix 500", ["phần mềm RSLogix 500"])
    a("FactoryTalk View", ["phần mềm HMI Rockwell FactoryTalk View"])
    a("GX Works", ["phần mềm lập trình Mitsubishi GX Works"])
    a("CX-Programmer", ["phần mềm lập trình Omron CX-Programmer"])
    a("Sysmac Studio", ["phần mềm Omron Sysmac Studio"])
    a("CODESYS", ["nền tảng lập trình PLC IEC 61131"])
    a("TwinCAT", ["phần mềm PLC/motion Beckhoff TwinCAT"])
    a("SoMachine", ["phần mềm Schneider SoMachine / EcoStruxure Machine Expert"])
    a("EcoStruxure", ["nền tảng Schneider EcoStruxure"])
    a("Unity Pro", ["phần mềm Schneider Unity Pro / Control Expert"])
    a("Control Expert", ["phần mềm Schneider Control Expert"])
    a("PC Worx", ["phần mềm Phoenix Contact"])
    a("ladder", ["chương trình ladder"])

    # --- I/O & signals ---
    a("I/O", ["ngõ vào/ra", "input/output"], "IO", "input/output")
    a("digital input", ["ngõ vào số", "DI"], "DI", "discrete input")
    a("digital output", ["ngõ ra số", "DO"], "DO", "discrete output")
    a("analog input", ["ngõ vào analog", "AI"], "AI")
    a("analog output", ["ngõ ra analog", "AO"], "AO")
    a("high-speed counter", ["bộ đếm tốc độ cao"], "HSC")
    a("pulse output", ["ngõ ra xung"])
    a("sinking", ["kiểu sinking (NPN)"])
    a("sourcing", ["kiểu sourcing (PNP)"])
    a("NPN", ["ngõ ra NPN (sinking)"])
    a("PNP", ["ngõ ra PNP (sourcing)"])
    a("dry contact", ["tiếp điểm khô", "tiếp điểm không nguồn"])
    a("wet contact", ["tiếp điểm ướt", "tiếp điểm có nguồn"])
    a("NO", ["thường mở", "normally open"], "normally open")
    a("NC", ["thường đóng", "normally closed"], "normally closed")
    a("COM", ["chung", "common"])
    a("24 VDC", ["nguồn 24 VDC"], "24VDC", "24 V DC")
    a("220 VAC", ["nguồn 220 VAC"], "220V", "230 VAC")
    a("4-20 mA", ["tín hiệu dòng 4–20 mA"], "4-20mA", "4 to 20 mA")
    a("0-20 mA", ["tín hiệu dòng 0–20 mA"])
    a("0-10 V", ["tín hiệu điện áp 0–10 V"], "0-10V")
    a("1-5 V", ["tín hiệu điện áp 1–5 V"])
    a("±10 V", ["tín hiệu ±10 V"], "+/-10V")
    a("HART", ["giao thức HART superimposed trên 4-20 mA"])
    a("NAMUR", ["cảm biến NAMUR / tín hiệu NAMUR"])
    a("two-wire", ["cảm biến/transmitter 2 dây"])
    a("three-wire", ["cảm biến 3 dây"])
    a("four-wire", ["transmitter 4 dây"])
    a("loop-powered", ["cấp nguồn từ vòng 4-20 mA"])
    a("isolated analog", ["analog cách ly"])
    a("differential input", ["ngõ vào vi sai"])
    a("single-ended", ["ngõ vào single-ended"])
    a("resolution", ["độ phân giải"])
    a("bit resolution", ["độ phân giải bit"])
    a("raw value", ["giá trị thô ADC/DAC"])
    a("engineering unit", ["đơn vị kỹ thuật"], "EU")
    a("scaling", ["đổi thang đo"])
    a("span", ["dải đo"])
    a("zero", ["điểm không", "zero"])
    a("LRV", ["giá trị dưới dải đo"], "lower range value")
    a("URV", ["giá trị trên dải đo"], "upper range value")
    a("range", ["phạm vi đo"])
    a("overrange", ["vượt dải"])
    a("underrange", ["dưới dải"])
    a("burnout", ["đứt cảm biến nhiệt (TC/RTD burnout)"])
    a("open circuit", ["hở mạch"])
    a("short circuit", ["ngắn mạch"])
    a("ground loop", ["vòng tiếp địa", "nhiễu do mass chung"])
    a("shield", ["lớp che chắn"], "screening")
    a("drain wire", ["dây drain của cáp che chắn"])
    a("twisted pair", ["cặp xoắn"])
    a("signal conditioner", ["bộ xử lý/đổi tín hiệu"])
    a("isolator", ["bộ cách ly tín hiệu"])
    a("barrier", ["hàng rào an toàn intrínsec"], "intrinsic safety barrier", "IS barrier")
    a("intrinsic safety", ["an toàn bản chất"], "Ex i", "I.S.")
    a("galvanic isolation", ["cách ly galvanic"])
    a("optocoupler", ["optocoupler", "optocoupler cách ly quang"])
    a("relay output", ["ngõ ra rơle"])
    a("transistor output", ["ngõ ra transistor"])
    a("triac output", ["ngõ ra triac"])
    a("SSR", ["rơle rắn"], "solid state relay")
    a("terminal block", ["domino", "cầu đấu dây"])
    a("marshalling", ["tủ/marshalling tín hiệu"])
    a("marshalling cabinet", ["tủ marshalling"])
    a("field junction box", ["hộp nối hiện trường"], "JB")
    a("cable gland", ["ốc siết cáp"])
    a("cable tray", ["máng cáp"])
    a("conduit", ["ống luồn dây"])
    a("ferrule", ["đầu cốt ống", "ferrule"])
    a("lugs", ["đầu cốt"])
    a("crimp", ["bấm cốt"])
    a("wire number", ["số dây"])
    a("core identification", ["nhận màu/lõi dây"])

    # --- Sensors & instruments ---
    a("proximity sensor", ["cảm biến tiệm cận"], "prox sensor", "proximity switch")
    a("inductive sensor", ["cảm biến tiệm cận cảm ứng"], "inductive proximity")
    a("capacitive sensor", ["cảm biến điện dung"])
    a("photoelectric sensor", ["cảm biến quang"])
    a("through-beam", ["cảm biến quang thu-phát đối diện"])
    a("retro-reflective", ["cảm biến quang gương"])
    a("diffuse sensor", ["cảm biến quang khuếch tán"])
    a("laser sensor", ["cảm biến laser"])
    a("ultrasonic sensor", ["cảm biến siêu âm"])
    a("vision sensor", ["cảm biến thị giác"])
    a("color sensor", ["cảm biến màu"])
    a("contrast sensor", ["cảm biến tương phản"])
    a("fiber optic sensor", ["cảm biến sợi quang"])
    a("limit switch", ["công tắc hành trình"])
    a("microswitch", ["vi công tắc"])
    a("reed switch", ["công tắc lưỡi gà"])
    a("float switch", ["công tắc phao"])
    a("level switch", ["công tắc mức"])
    a("pressure switch", ["công tắc áp suất"])
    a("temperature switch", ["công tắc nhiệt"])
    a("flow switch", ["công tắc lưu lượng"])
    a("vacuum switch", ["công tắc chân không"])
    a("speed switch", ["công tắc tốc độ"])
    a("tilt switch", ["công tắc nghiêng"])
    a("encoder", ["bộ mã hóa", "encoder"])
    a("incremental encoder", ["encoder tăng"])
    a("absolute encoder", ["encoder tuyệt đối"])
    a("rotary encoder", ["encoder quay"])
    a("linear encoder", ["encoder thẳng"])
    a("resolver", ["resolver"])
    a("tachometer", ["máy đo tốc độ"])
    a("LVDT", ["cảm biến dịch chuyển biến áp vi sai"])
    a("load cell", ["cảm biến lực", "loadcell"])
    a("strain gauge", ["điện trở biến dạng"])
    a("RTD", ["cảm biến nhiệt điện trở"], "resistance temperature detector")
    a("PT100", ["cảm biến PT100 (100 Ω ở 0 °C)"])
    a("PT1000", ["cảm biến PT1000"])
    a("thermocouple", ["cặp nhiệt điện"], "TC")
    a("type K", ["cặp nhiệt điện type K"])
    a("type J", ["cặp nhiệt điện type J"])
    a("type T", ["cặp nhiệt điện type T"])
    a("type N", ["cặp nhiệt điện type N"])
    a("type S", ["cặp nhiệt điện type S"])
    a("type B", ["cặp nhiệt điện type B"])
    a("cold junction", ["mối hàn lạnh", "bù mối lạnh"])
    a("thermowell", ["ống bảo vệ cảm biến nhiệt"])
    a("thermistor", ["điện trở nhiệt"])
    a("infrared thermometer", ["nhiệt kế hồng ngoại"])
    a("pyrometer", ["nhiệt kế bức xạ"])
    a("orifice plate", ["lỗ tiết lưu", "orifice"])
    a("venturi", ["ống Venturi"])
    a("pitot tube", ["ống Pitot"])
    a("rotameter", ["lưu lượng kế phao"])
    a("turbine flowmeter", ["đồng hồ lưu lượng turbine"])
    a("magnetic flowmeter", ["đồng hồ lưu lượng điện từ"], "magmeter")
    a("vortex flowmeter", ["đồng hồ lưu lượng vortex"])
    a("Coriolis flowmeter", ["đồng hồ lưu lượng Coriolis"])
    a("ultrasonic flowmeter", ["đồng hồ lưu lượng siêu âm"])
    a("positive displacement meter", ["đồng hồ thể tích"])
    a("DP transmitter", ["bộ truyền áp suất chênh"], "differential pressure transmitter")
    a("orifice", ["tiết lưu"])
    a("manifold valve", ["cụm van manifold 3/5 ngã"])
    a("impulse line", ["ống xung áp"])
    a("diaphragm seal", ["màng ngăn", "diaphragm seal"])
    a("capillary", ["ống mao dẫn"])
    a("radar level", ["đo mức radar"])
    a("guided wave radar", ["radar ống dẫn sóng"], "GWR")
    a("ultrasonic level", ["đo mức siêu âm"])
    a("displacer", ["phao displacer đo mức"])
    a("DP level", ["đo mức bằng áp suất chênh"])
    a("load cell level", ["cân silo / đo mức bằng loadcell"])
    a("tuning fork", ["cảm biến mức càng rung"])
    a("capacitance level", ["đo mức điện dung"])
    a("conductivity level", ["đo mức dẫn điện"])
    a("pH meter", ["máy đo pH"])
    a("ORP", ["thế oxy hóa-khử"], "oxidation-reduction potential")
    a("conductivity meter", ["máy đo độ dẫn"])
    a("DO meter", ["máy đo oxy hòa tan"], "dissolved oxygen")
    a("turbidity", ["độ đục"])
    a("analyzer", ["máy phân tích"])
    a("gas detector", ["đầu báo khí"])
    a("LEL", ["giới hạn nổ dưới"], "lower explosive limit")
    a("UEL", ["giới hạn nổ trên"])
    a("VOC", ["hợp chất hữu cơ bay hơi"])
    a("vibration sensor", ["cảm biến rung"])
    a("accelerometer", ["gia tốc kế"])
    a("proximity probe", ["đầu dò tiệm cận trục (Bently)"])
    a("keyphasor", ["tín hiệu mốc pha"])
    a("humidity sensor", ["cảm biến độ ẩm"])
    a("dew point", ["điểm sương"])
    a("barometer", ["áp kế khí quyển"])
    a("vacuum gauge", ["đồng hồ chân không"])
    a("compound gauge", ["đồng hồ áp/chân không"])
    a("gauge pressure", ["áp suất đồng hồ (so với khí quyển)"])
    a("absolute pressure", ["áp suất tuyệt đối"])
    a("atmospheric pressure", ["áp suất khí quyển"])
    a("vacuum", ["chân không"])
    a("calibrator", ["máy hiệu chuẩn"])
    a("handheld communicator", ["handheld HART communicator"])
    a("multimeter", ["đồng hồ vạn năng"])
    a("clamp meter", ["ampe kìm"])
    a("megger", ["đồng hồ đo cách điện"], "insulation tester")
    a("loop calibrator", ["máy hiệu chuẩn vòng 4-20 mA"])
    a("decade box", ["hộp điện trở thập phân"])

    # --- Actuators, valves, pneumatics, hydraulics ---
    a("actuator", ["bộ chấp hành"])
    a("on-off valve", ["van đóng-mở"])
    a("control valve", ["van điều khiển"])
    a("solenoid valve", ["van điện từ"])
    a("pilot valve", ["van mồi"])
    a("pilot operated", ["điều khiển gián tiếp (pilot)"])
    a("direct acting", ["tác động trực tiếp"])
    a("normally closed valve", ["van thường đóng"])
    a("normally open valve", ["van thường mở"])
    a("ball valve", ["van bi"])
    a("gate valve", ["van cổng"])
    a("globe valve", ["van cầu"])
    a("butterfly valve", ["van bướm"])
    a("check valve", ["van một chiều"])
    a("needle valve", ["van kim"])
    a("diaphragm valve", ["van màng"])
    a("pinch valve", ["van kẹp ống"])
    a("knife gate", ["van dao"])
    a("plug valve", ["van côn"])
    a("angle seat valve", ["van góc"])
    a("safety valve", ["van an toàn"])
    a("relief valve", ["van xả áp"])
    a("PSV", ["van an toàn áp suất"], "pressure safety valve")
    a("PRV", ["van giảm áp"], "pressure reducing valve")
    a("PCV", ["van điều áp"])
    a("breather valve", ["van thở bồn"])
    a("blowdown valve", ["van xả đáy"])
    a("drain valve", ["van xả"])
    a("vent valve", ["van thông hơi"])
    a("isolation valve", ["van cô lập"])
    a("block valve", ["van chặn"])
    a("bleed valve", ["van xả nhỏ"])
    a("double block and bleed", ["cô lập kép và xả"], "DBB")
    a("positioner", ["bộ định vị van"])
    a("smart positioner", ["positioner thông minh"])
    a("I/P converter", ["bộ đổi 4-20 mA sang khí nén"], "current to pneumatic")
    a("air filter regulator", ["bộ lọc-chỉnh áp khí nén"], "AFR")
    a("fail-open", ["mất tín hiệu thì mở"], "FO")
    a("fail-close", ["mất tín hiệu thì đóng"], "FC")
    a("fail-in-place", ["mất tín hiệu giữ nguyên"], "FL")
    a("fail-safe", ["an toàn khi sự cố"])
    a("Cv", ["hệ số lưu lượng van"])
    a("Kv", ["hệ số lưu lượng van (metric)"])
    a("valve trim", ["cụm trong van"])
    a("seat", ["đế van"])
    a("stem", ["ty van"])
    a("packing", ["phớt ty van"])
    a("actuator spring", ["lò xo actuator"])
    a("rack and pinion", ["actuator bánh răng-thanh răng"])
    a("scotch yoke", ["actuator scotch yoke"])
    a("electric actuator", ["actuator điện"])
    a("pneumatic actuator", ["actuator khí nén"])
    a("hydraulic actuator", ["actuator thủy lực"])
    a("damper actuator", ["động cơ van gió"])
    a("cylinder", ["xylanh"])
    a("pneumatic cylinder", ["xylanh khí nén"])
    a("hydraulic cylinder", ["xylanh thủy lực"])
    a("single acting", ["tác động đơn"])
    a("double acting", ["tác động kép"])
    a("rodless cylinder", ["xylanh không ty"])
    a("compact cylinder", ["xylanh compact"])
    a("guided cylinder", ["xylanh dẫn hướng"])
    a("rotary actuator", ["actuator quay"])
    a("gripper", ["tay kẹp"])
    a("vacuum cup", ["núm hút chân không"])
    a("ejector", ["ejector chân không"])
    a("FRL", ["bộ lọc-chỉnh áp-bôi trơn"], "filter regulator lubricator")
    a("air service unit", ["bộ xử lý khí nén"])
    a("lubricator", ["bộ bôi trơn khí nén"])
    a("silencer", ["giảm thanh xả khí"])
    a("muffler", ["giảm thanh"])
    a("quick exhaust", ["van xả nhanh"])
    a("flow control valve", ["van tiết lưu"])
    a("throttle valve", ["van tiết lưu"])
    a("one-touch fitting", ["co nối nhanh"])
    a("push-in fitting", ["co bấm ống"])
    a("manifold", ["cụm chia", "manifold"])
    a("valve terminal", ["cụm van điện từ"])
    a("ISO valve", ["van khí theo ISO"])
    a("5/2 valve", ["van 5/2"])
    a("5/3 valve", ["van 5/3"])
    a("3/2 valve", ["van 3/2"])
    a("2/2 valve", ["van 2/2"])
    a("closed center", ["van 5/3 tâm đóng"])
    a("open center", ["van 5/3 tâm mở"])
    a("pressure center", ["van 5/3 tâm áp"])
    a("air compressor", ["máy nén khí"])
    a("receiver tank", ["bình chứa khí"])
    a("dryer", ["máy sấy khí"])
    a("refrigerated dryer", ["máy sấy khí lạnh"])
    a("desiccant dryer", ["máy sấy khí hấp thụ"])
    a("dew point sensor", ["cảm biến điểm sương"])
    a("condensate drain", ["van xả nước ngưng"])
    a("hydraulic power pack", ["bộ nguồn thủy lực"])
    a("hydraulic pump", ["bơm thủy lực"])
    a("gear pump", ["bơm bánh răng"])
    a("vane pump", ["bơm cánh gạt"])
    a("piston pump", ["bơm piston"])
    a("proportional valve", ["van tỷ lệ"])
    a("servo valve", ["van servo thủy lực"])
    a("accumulator", ["bình tích năng"])
    a("hydraulic filter", ["lọc thủy lực"])
    a("heat exchanger", ["bộ trao đổi nhiệt"])
    a("oil cooler", ["két làm mát dầu"])
    a("pressure relief", ["van an toàn thủy lực"])
    a("counterbalance valve", ["van cân bằng"])
    a("pilot check", ["van một chiều điều khiển"])
    a("hose", ["ống mềm"])
    a("fitting", ["co nối"])

    # --- Motors, drives, motion ---
    a("motor", ["động cơ"])
    a("induction motor", ["động cơ cảm ứng", "động cơ không đồng bộ"])
    a("synchronous motor", ["động cơ đồng bộ"])
    a("servo motor", ["động cơ servo"])
    a("stepper motor", ["động cơ bước"])
    a("DC motor", ["động cơ một chiều"])
    a("BLDC", ["động cơ DC không chổi than"], "brushless DC")
    a("linear motor", ["động cơ thẳng"])
    a("torque motor", ["động cơ moment"])
    a("gearmotor", ["động cơ giảm tốc"])
    a("gearbox", ["hộp giảm tốc"])
    a("helical gearbox", ["hộp giảm tốc bánh răng nghiêng"])
    a("worm gearbox", ["hộp giảm tốc bánh vít"])
    a("planetary gearbox", ["hộp giảm tốc hành tinh"])
    a("coupling", ["khớp nối"])
    a("flexible coupling", ["khớp nối đàn hồi"])
    a("jaw coupling", ["khớp nối hàm"])
    a("oldham coupling", ["khớp nối Oldham"])
    a("bellows coupling", ["khớp nối ống sóng"])
    a("pulley", ["puly"])
    a("timing belt", ["dây đai răng"])
    a("V-belt", ["dây curoa hình V"])
    a("chain drive", ["truyền động xích"])
    a("sprocket", ["bánh nhông"])
    a("ball screw", ["vít me bi"])
    a("lead screw", ["vít me"])
    a("linear guide", ["ray trượt"])
    a("linear rail", ["thanh trượt"])
    a("bearing", ["bạc đạn", "ổ lăn"])
    a("pillow block", ["gối đỡ"])
    a("brake", ["phanh"])
    a("electromagnetic brake", ["phanh điện từ"])
    a("clutch", ["ly hợp"])
    a("flywheel", ["bánh đà"])
    a("inertia", ["mômen quán tính"])
    a("backlash", ["khe hở bánh răng"])
    a("stiffness", ["độ cứng"])
    a("resonance", ["cộng hưởng"])
    a("VFD", ["biến tần"], "variable frequency drive", "inverter", "AC drive")
    a("soft starter", ["khởi động mềm"])
    a("star-delta", ["khởi động sao-tam giác"], "Y-Δ", "star delta starter")
    a("DOL", ["khởi động trực tiếp"], "direct on line")
    a("servo drive", ["bộ điều khiển servo"])
    a("stepper drive", ["driver động cơ bước"])
    a("DC drive", ["bộ điều khiển động cơ DC"])
    a("regenerative", ["hồi sinh năng lượng"])
    a("brake resistor", ["điện trở hãm"])
    a("chopper", ["mạch chopper hãm"])
    a("DC bus", ["thanh cái DC", "bus DC"])
    a("rectifier", ["bộ chỉnh lưu"])
    a("IGBT", ["transistor lưỡng cực cổng cách ly"])
    a("PWM carrier", ["tần số mang PWM"])
    a("switching frequency", ["tần số đóng cắt"])
    a("V/f", ["điều khiển V/f"], "V/Hz")
    a("sensorless vector", ["vector không encoder"])
    a("vector control", ["điều khiển vector"])
    a("field oriented control", ["điều khiển hướng trường"], "FOC")
    a("torque control", ["điều khiển moment"])
    a("speed control", ["điều khiển tốc độ"])
    a("position control", ["điều khiển vị trí"])
    a("homing", ["về gốc", "home"])
    a("home sensor", ["cảm biến gốc"])
    a("index pulse", ["xung Z / index"])
    a("electronic gearing", ["bánh răng điện tử"])
    a("cam profile", ["profile cam điện tử"])
    a("interpolation", ["nội suy"])
    a("linear interpolation", ["nội suy thẳng"])
    a("circular interpolation", ["nội suy cung"])
    a("jerk", ["giật (đạo hàm gia tốc)"])
    a("acceleration", ["gia tốc"])
    a("deceleration", ["hãm tốc"])
    a("S-curve", ["gia tốc đường S"])
    a("trapezoidal profile", ["profile hình thang"])
    a("following error", ["sai số bám"])
    a("in-position", ["đã vào vị trí"])
    a("enable", ["cho phép hoạt động"])
    a("servo on", ["bật servo"])
    a("servo off", ["tắt servo"])
    a("fault reset", ["xóa lỗi"])
    a("overcurrent", ["quá dòng"])
    a("overvoltage", ["quá áp"])
    a("undervoltage", ["dưới áp"])
    a("overtemperature", ["quá nhiệt"])
    a("overload", ["quá tải"])
    a("stall", ["kẹt / mất bước"])
    a("loss of follow", ["mất bám"])
    a("encoder error", ["lỗi encoder"])
    a("phase loss", ["mất pha"])
    a("ground fault", ["chạm đất"])
    a("short to ground", ["chạm mass"])
    a("MCC", ["trung tâm điều khiển động cơ"], "motor control center")
    a("motor starter", ["bộ khởi động động cơ"])
    a("contactor", ["khởi động từ", "contactor"])
    a("overload relay", ["rơle nhiệt"])
    a("thermal overload", ["bảo vệ nhiệt động cơ"])
    a("MPCB", ["aptomat bảo vệ động cơ"], "motor protection circuit breaker")
    a("inverter duty motor", ["động cơ dùng với biến tần"])
    a("inverter-rated", ["chịu được PWM biến tần"])
    a("dV/dt filter", ["lọc dV/dt"])
    a("sine filter", ["lọc sine"])
    a("line reactor", ["cuộn kháng nguồn"])
    a("DC choke", ["cuộn kháng DC"])
    a("EMC filter", ["lọc EMC"])
    a("shielded motor cable", ["cáp động cơ có che chắn"])
    a("rated current", ["dòng định mức"])
    a("rated voltage", ["điện áp định mức"])
    a("rated speed", ["tốc độ định mức"])
    a("rated power", ["công suất định mức"])
    a("rated torque", ["moment định mức"])
    a("rated frequency", ["tần số định mức"])
    a("poles", ["số cực động cơ"])
    a("slip", ["độ trượt"])
    a("power factor", ["hệ số công suất"], "PF")
    a("efficiency", ["hiệu suất"])
    a("IE3", ["cấp hiệu suất IE3"])
    a("IE4", ["cấp hiệu suất IE4"])
    a("nameplate", ["nhãn thông số"])
    a("frame size", ["cỡ vỏ động cơ"])
    a("IP rating", ["cấp bảo vệ IP"], "ingress protection")
    a("IP65", ["cấp bảo vệ IP65"])
    a("IP67", ["cấp bảo vệ IP67"])
    a("NEMA", ["tiêu chuẩn NEMA"])
    a("IEC frame", ["cỡ vỏ IEC"])

    # --- Electrical ---
    a("circuit breaker", ["máy cắt", "aptomat"])
    a("MCB", ["aptomat hạt"], "miniature circuit breaker")
    a("MCCB", ["aptomat khối"], "molded case circuit breaker")
    a("ACB", ["máy cắt không khí"], "air circuit breaker")
    a("VCB", ["máy cắt chân không"], "vacuum circuit breaker")
    a("RCCB", ["CB chống rò"], "ELCB", "earth leakage")
    a("RCBO", ["CB vừa quá tải vừa chống rò"])
    a("AFDD", ["bảo vệ hồ quang sự cố"])
    a("fuse", ["cầu chì"])
    a("NH fuse", ["cầu chì NH"])
    a("disconnect", ["cầu dao cách ly"], "isolator switch", "disconnector")
    a("changeover", ["chuyển nguồn"], "ATS", "automatic transfer switch")
    a("UPS", ["bộ lưu điện"])
    a("inverter UPS", ["UPS online / inverter"])
    a("battery", ["ắc quy", "pin"])
    a("charger", ["bộ sạc"])
    a("transformer", ["máy biến áp"])
    a("control transformer", ["biến áp điều khiển"])
    a("isolation transformer", ["biến áp cách ly"])
    a("autotransformer", ["biến áp tự ngẫu"])
    a("CT", ["biến dòng"], "current transformer")
    a("VT", ["biến điện áp"], "PT", "potential transformer", "voltage transformer")
    a("busbar", ["thanh cái"])
    a("panel", ["tủ điện"])
    a("switchgear", ["tủ hợp bộ"])
    a("MCC panel", ["tủ MCC"])
    a("PCC", ["tủ phân phối chính"], "power control center")
    a("PDB", ["tủ phân phối"], "power distribution board")
    a("lighting panel", ["tủ chiếu sáng"])
    a("control panel", ["tủ điều khiển"])
    a("PLC cabinet", ["tủ PLC"])
    a("drive cabinet", ["tủ biến tần/servo"])
    a("enclosure", ["vỏ tủ"])
    a("DIN rail", ["ray DIN"])
    a("backplate", ["tấm lắp trong tủ"])
    a("gland plate", ["tấm ốp ốc cáp"])
    a("earthing", ["tiếp địa"], "grounding")
    a("PE", ["dây bảo vệ", "protective earth"])
    a("PEN", ["dây PEN"])
    a("neutral", ["trung tính", "N"])
    a("phase", ["pha"])
    a("three-phase", ["ba pha"])
    a("single-phase", ["một pha"])
    a("line-to-line", ["điện áp dây"])
    a("line-to-neutral", ["điện áp pha"])
    a("short-circuit current", ["dòng ngắn mạch"], "Icu", "Ics")
    a("breaking capacity", ["khả năng cắt"])
    a("selectivity", ["chọn lọc bảo vệ"])
    a("cascade protection", ["bảo vệ phối hợp"])
    a("SPD", ["chống sét lan truyền"], "surge protective device")
    a("TVSS", ["chống sét van"])
    a("harmonic", ["sóng hài"])
    a("THD", ["tổng méo hài"], "total harmonic distortion")
    a("power quality", ["chất lượng điện"])
    a("kWh", ["kilowatt giờ"])
    a("kW", ["kilowatt"])
    a("kVA", ["kilovolt-ampe"])
    a("kVAR", ["kilovar"])
    a("demand", ["công suất nhu cầu"])
    a("power meter", ["đồng hồ điện", "multifunction meter"])
    a("energy meter", ["công tơ điện"])
    a("capacitor bank", ["tủ tụ bù"])
    a("APFC", ["bù công suất tự động"])
    a("reactor", ["cuộn kháng"])
    a("24 V PSU", ["nguồn 24 V"], "power supply", "SMPS")
    a("redundancy module", ["module nguồn dự phòng"])
    a("buffer module", ["module đệm nguồn"])
    a("DC UPS", ["UPS một chiều 24 V"])
    a("push button", ["nút nhấn"])
    a("mushroom button", ["nút nấm"])
    a("selector switch", ["công tắc chọn"])
    a("key switch", ["công tắc chìa"])
    a("pilot light", ["đèn báo"])
    a("stack light", ["đèn tháp"], "tower light", "signal tower")
    a("buzzer", ["còi"])
    a("horn", ["kèn báo"])
    a("beacon", ["đèn xoay / đèn cảnh báo"])
    a("E-stop", ["nút dừng khẩn cấp"], "emergency stop", "EMO")
    a("enable switch", ["công tắc enable (3 vị trí)"])
    a("deadman switch", ["công tắc chết người"])
    a("two-hand control", ["điều khiển hai tay"])
    a("foot switch", ["công tắc chân"])
    a("pendant", ["hộp treo điều khiển"])
    a("teach pendant", ["bảng dạy robot"])
    a("HMI panel", ["màn hình HMI"])
    a("industrial PC", ["máy tính công nghiệp"], "IPC")
    a("panel PC", ["máy tính gắn tủ"])
    a("KVM", ["bộ chuyển bàn phím-màn hình-chuột"])

    # --- Safety ---
    a("functional safety", ["an toàn chức năng"])
    a("SIL", ["mức toàn vẹn an toàn"], "safety integrity level")
    a("PL", ["mức hiệu năng an toàn ISO 13849"], "performance level")
    a("Category", ["loại kiến trúc an toàn (Cat. B, 1–4)"])
    a("PFH", ["xác suất hỏng nguy hiểm theo giờ"])
    a("PFD", ["xác suất hỏng khi có nhu cầu"])
    a("SFF", ["tỷ lệ hỏng an toàn"])
    a("HFT", ["dung sai hỏng phần cứng"])
    a("proof test", ["thử nghiệm định kỳ an toàn"])
    a("safety PLC", ["PLC an toàn"])
    a("safety relay", ["rơle an toàn"])
    a("safety I/O", ["mô-đun I/O an toàn"])
    a("light curtain", ["rèm quang an toàn"])
    a("safety laser scanner", ["máy quét laser an toàn"])
    a("safety mat", ["thảm an toàn"])
    a("safety edge", ["cạnh an toàn"])
    a("interlock switch", ["công tắc liên động cửa"])
    a("guard locking", ["khóa cửa bảo vệ"])
    a("trapped key", ["hệ chìa bị nhốt"])
    a("safety gate", ["cửa an toàn"])
    a("fence", ["hàng rào bảo vệ"])
    a("muting", ["tạm bỏ qua rèm quang (muting)"])
    a("blanking", ["che bớt chùm rèm quang"])
    a("STO", ["Safe Torque Off"])
    a("SS1", ["Safe Stop 1"])
    a("SS2", ["Safe Stop 2"])
    a("SOS", ["Safe Operating Stop"])
    a("SLS", ["Safely Limited Speed"])
    a("SLP", ["Safely Limited Position"])
    a("SDI", ["Safe Direction"])
    a("SBC", ["Safe Brake Control"])
    a("SSM", ["Safe Speed Monitor"])
    a("LOTO", ["khóa-gắn thẻ"], "lockout tagout")
    a("PPE", ["trang bị bảo hộ"], "personal protective equipment")
    a("risk assessment", ["đánh giá rủi ro"])
    a("HAZOP", ["phân tích mối nguy và khả năng vận hành"])
    a("FMEA", ["phân tích dạng hỏng và ảnh hưởng"])
    a("FTA", ["cây sự cố"])
    a("SIS", ["hệ thống instrument an toàn"], "safety instrumented system")
    a("SIF", ["chức năng instrument an toàn"])
    a("ESD", ["dừng khẩn cấp quá trình"], "emergency shutdown")
    a("EDP", ["hệ thống dập khẩn cấp"])
    a("fire and gas", ["hệ thống cháy-khí"], "F&G")
    a("BPCS", ["hệ thống điều khiển quá trình cơ bản"])
    a("independent protection layer", ["lớp bảo vệ độc lập"], "IPL")
    a("alarm management", ["quản lý báo động"])
    a("alarm", ["báo động", "cảnh báo"])
    a("warning", ["cảnh báo"])
    a("trip", ["cắt / trip"])
    a("acknowledge", ["xác nhận báo động"], "ACK")
    a("reset", ["reset"])
    a("first-out", ["báo động đầu tiên"])
    a("priority", ["mức ưu tiên"])
    a("ISA-18.2", ["tiêu chuẩn quản lý alarm"])

    # --- Fieldbus / industrial network ---
    a("fieldbus", ["mạng hiện trường"])
    a("Modbus", ["giao thức Modbus"])
    a("Modbus RTU", ["Modbus RTU (nối tiếp)"])
    a("Modbus ASCII", ["Modbus ASCII"])
    a("Modbus TCP", ["Modbus TCP/IP"])
    a("holding register", ["thanh ghi holding (4x)"])
    a("input register", ["thanh ghi input (3x)"])
    a("coil", ["coil Modbus (0x)"])
    a("discrete input", ["discrete input Modbus (1x)"])
    a("function code", ["mã chức năng Modbus"])
    a("slave ID", ["địa chỉ slave"], "unit ID")
    a("baud rate", ["tốc độ baud"])
    a("parity", ["chẵn lẻ"])
    a("stop bit", ["bit dừng"])
    a("RS-232", ["cổng RS-232"])
    a("RS-485", ["cổng RS-485"])
    a("RS-422", ["cổng RS-422"])
    a("USB", ["cổng USB"])
    a("Profibus", ["mạng Profibus"])
    a("Profibus DP", ["Profibus DP"])
    a("Profibus PA", ["Profibus PA"])
    a("Profinet", ["mạng Profinet"])
    a("Profinet IO", ["Profinet IO"])
    a("IRT", ["isochronous real time"])
    a("GSD", ["file GSD thiết bị Profibus"])
    a("GSDML", ["file GSDML thiết bị Profinet"])
    a("EtherCAT", ["mạng EtherCAT"])
    a("CoE", ["CANopen over EtherCAT"])
    a("EoE", ["Ethernet over EtherCAT"])
    a("FoE", ["File over EtherCAT"])
    a("EtherNet/IP", ["mạng EtherNet/IP"])
    a("CIP", ["Common Industrial Protocol"])
    a("DeviceNet", ["mạng DeviceNet"])
    a("ControlNet", ["mạng ControlNet"])
    a("CANopen", ["mạng CANopen"])
    a("CAN bus", ["mạng CAN"])
    a("PDO", ["process data object"])
    a("SDO", ["service data object"])
    a("NMT", ["network management CANopen"])
    a("heartbeat", ["xung sống"])
    a("node-ID", ["địa chỉ node"])
    a("CC-Link", ["mạng CC-Link"])
    a("CC-Link IE", ["mạng CC-Link IE"])
    a("POWERLINK", ["mạng Ethernet POWERLINK"])
    a("Sercos", ["mạng Sercos"])
    a("MECHATROLINK", ["mạng MECHATROLINK"])
    a("AS-Interface", ["mạng AS-i"], "AS-i")
    a("IO-Link", ["giao thức IO-Link"])
    a("IO-Link master", ["master IO-Link"])
    a("HART-IP", ["HART trên Ethernet"])
    a("Foundation Fieldbus", ["mạng Foundation Fieldbus"], "FF")
    a("OPC", ["OLE for Process Control / Open Platform Communications"])
    a("OPC DA", ["OPC Data Access"])
    a("OPC UA", ["OPC Unified Architecture"])
    a("OPC UA server", ["máy chủ OPC UA"])
    a("OPC UA client", ["máy khách OPC UA"])
    a("MQTT", ["giao thức MQTT"])
    a("Sparkplug", ["MQTT Sparkplug B"])
    a("REST API", ["giao diện REST"])
    a("SNMP", ["giao thức SNMP"])
    a("NTP", ["đồng bộ thời gian NTP"])
    a("PTP", ["Precision Time Protocol"])
    a("VLAN", ["mạng LAN ảo"])
    a("NAT", ["chuyển đổi địa chỉ mạng"])
    a("subnet mask", ["mặt nạ mạng con"])
    a("gateway", ["cổng ra"])
    a("DHCP", ["cấp IP động"])
    a("static IP", ["IP tĩnh"])
    a("MAC address", ["địa chỉ MAC"])
    a("managed switch", ["switch quản lý"])
    a("unmanaged switch", ["switch không quản lý"])
    a("industrial switch", ["switch công nghiệp"])
    a("ring topology", ["tô-pô vòng"])
    a("MRP", ["Media Redundancy Protocol"])
    a("PRP", ["Parallel Redundancy Protocol"])
    a("HSR", ["High-availability Seamless Redundancy"])
    a("RSTP", ["Rapid Spanning Tree Protocol"])
    a("firewall", ["tường lửa"])
    a("DMZ", ["vùng phi quân sự mạng"])
    a("VPN", ["mạng riêng ảo"])
    a("remote access", ["truy cập từ xa"])
    a("OT network", ["mạng vận hành (OT)"])
    a("IT/OT", ["tích hợp IT và OT"])
    a("cybersecurity", ["an ninh mạng"])
    a("IEC 62443", ["tiêu chuẩn an ninh mạng IACS"])
    a("patch management", ["quản lý vá lỗi"])
    a("whitelist", ["danh sách trắng"])
    a("deep packet inspection", ["soi gói tin sâu"])
    a("gateway protocol", ["bộ chuyển giao thức"])
    a("protocol converter", ["bộ đổi giao thức"])
    a("serial server", ["máy chủ chuyển đổi RS-485/Ethernet"])
    a("media converter", ["bộ đổi quang-điện"])
    a("fiber optic", ["cáp quang"])
    a("single mode", ["sợi đơn mode"])
    a("multimode", ["sợi đa mode"])
    a("SFP", ["module quang SFP"])
    a("RJ45", ["đầu RJ45"])
    a("M12", ["đầu nối M12"])
    a("M8", ["đầu nối M8"])
    a("7/8 connector", ["đầu 7/8 cấp nguồn"])
    a("D-sub", ["đầu D-sub"])
    a("Profibus connector", ["đầu Profibus"])
    a("terminating resistor", ["điện trở kết thúc"])
    a("bias resistor", ["điện trở bias RS-485"])

    # --- Robotics / CNC / machine ---
    a("industrial robot", ["robot công nghiệp"])
    a("cobot", ["robot cộng tác"], "collaborative robot")
    a("SCARA", ["robot SCARA"])
    a("delta robot", ["robot delta"])
    a("cartesian robot", ["robot cartesian / gantry"])
    a("gantry", ["cổng gantry"])
    a("articulated robot", ["robot khớp nối"])
    a("payload", ["tải trọng"])
    a("reach", ["tầm với"])
    a("TCP", ["điểm tâm dụng cụ"], "tool center point")
    a("tool frame", ["hệ tọa độ dao/cụ"])
    a("user frame", ["hệ tọa độ người dùng"])
    a("joint space", ["không gian khớp"])
    a("cartesian space", ["không gian Descartes"])
    a("singularity", ["điểm kỳ dị"])
    a("end effector", ["cơ cấu tác động cuối"])
    a("EOAT", ["dụng cụ đầu robot"], "end of arm tooling")
    a("force sensor", ["cảm biến lực"])
    a("vision system", ["hệ thống thị giác máy"])
    a("machine vision", ["thị giác máy"])
    a("camera", ["camera"])
    a("lens", ["ống kính"])
    a("lighting", ["đèn chiếu"])
    a("barcode", ["mã vạch"])
    a("QR code", ["mã QR"])
    a("DataMatrix", ["mã DataMatrix"])
    a("OCR", ["nhận dạng ký tự quang học"])
    a("pick and place", ["gắp-đặt"])
    a("palletizing", ["xếp pallet"])
    a("depalletizing", ["dỡ pallet"])
    a("CNC", ["máy CNC", "Computer Numerical Control"])
    a("G-code", ["mã G"])
    a("M-code", ["mã M"])
    a("spindle", ["trục chính"])
    a("tool changer", ["thay dao"])
    a("ATC", ["kho dao tự động"])
    a("work offset", ["offset phôi"])
    a("tool offset", ["offset dao"])
    a("feedrate", ["tốc độ tiến"])
    a("rapid traverse", ["chạy nhanh"])
    a("coolant", ["dung dịch làm nguội"])
    a("chip conveyor", ["băng tải phoi"])
    a("probe", ["đầu dò"])
    a("AGV", ["xe tự hành"], "automated guided vehicle")
    a("AMR", ["robot di động tự hành"], "autonomous mobile robot")
    a("AS/RS", ["kho tự động"], "automated storage and retrieval")
    a("conveyor", ["băng tải"])
    a("belt conveyor", ["băng tải đai"])
    a("roller conveyor", ["băng tải con lăn"])
    a("chain conveyor", ["băng tải xích"])
    a("screw conveyor", ["vít tải"])
    a("vibratory feeder", ["máng rung"])
    a("bowl feeder", ["mâm rung cấp phôi"])
    a("indexer", ["bàn chia"])
    a("rotary table", ["bàn quay"])
    a("linear transfer", ["bàn chuyển tuyến tính"])
    a("press", ["máy ép"])
    a("punch press", ["máy đột"])
    a("injection molding", ["ép nhựa"])
    a("extruder", ["máy đùn"])
    a("packaging machine", ["máy đóng gói"])
    a("labeler", ["máy dán nhãn"])
    a("checkweigher", ["cân kiểm tra"])
    a("metal detector", ["máy dò kim loại"])
    a("X-ray inspection", ["máy X-quang kiểm tra"])

    # --- Process / quality / production ---
    a("PID", ["điều khiển tỷ lệ-tích phân-vi phân"], "proportional-integral-derivative")
    a("P-gain", ["hệ số P"], "proportional gain", "Kp")
    a("I-gain", ["hệ số I"], "integral gain", "Ki", "Ti")
    a("D-gain", ["hệ số D"], "derivative gain", "Kd", "Td")
    a("autotune", ["tự chỉnh PID"])
    a("bump test", ["thử nhiễu để nhận dạng quá trình"])
    a("time constant", ["hằng số thời gian"])
    a("dead time", ["thời gian chết", "độ trễ vận chuyển"])
    a("lag", ["trễ bậc nhất"])
    a("lead", ["khâu sớm pha"])
    a("filter", ["bộ lọc"])
    a("low-pass filter", ["lọc thông thấp"])
    a("moving average", ["trung bình trượt"])
    a("sample time", ["chu kỳ lấy mẫu"])
    a("SP", ["setpoint"])
    a("OEE", ["hiệu suất thiết bị tổng thể"], "overall equipment effectiveness")
    a("MTBF", ["thời gian trung bình giữa hai lần hỏng"], "mean time between failures")
    a("MTTR", ["thời gian trung bình sửa chữa"], "mean time to repair")
    a("availability", ["độ sẵn sàng"])
    a("throughput", ["năng suất / lưu lượng ra"])
    a("cycle time", ["thời gian chu kỳ"])
    a("takt time", ["nhịp sản xuất"])
    a("changeover", ["đổi mã / chuyển khuôn"])
    a("SMED", ["đổi khuôn nhanh"])
    a("poka-yoke", ["chống nhầm", "poka-yoke"])
    a("andon", ["hệ thống andon"])
    a("kanban", ["kanban"])
    a("lean", ["sản xuất tinh gọn"])
    a("Six Sigma", ["Six Sigma"])
    a("SPC", ["kiểm soát quá trình thống kê"])
    a("Cp", ["chỉ số năng lực Cp"])
    a("Cpk", ["chỉ số năng lực Cpk"])
    a("tolerance", ["dung sai"])
    a("specification", ["đặc tính kỹ thuật"])
    a("SOP", ["quy trình thao tác chuẩn"])
    a("work instruction", ["hướng dẫn công việc"])
    a("traceability", ["truy xuất nguồn gốc"])
    a("serial number", ["số serial"])
    a("batch number", ["số mẻ"])
    a("genealogy", ["phả hệ sản phẩm"])
    a("reject", ["loại"])
    a("rework", ["gia công lại"])
    a("scrap", ["phế phẩm"])
    a("yield", ["tỷ lệ đạt"])
    a("first pass yield", ["tỷ lệ đạt lần đầu"], "FPY")
    a("downtime", ["thời gian dừng máy"])
    a("uptime", ["thời gian chạy máy"])
    a("preventive maintenance", ["bảo trì phòng ngừa"], "PM")
    a("predictive maintenance", ["bảo trì dự đoán"])
    a("condition monitoring", ["giám sát tình trạng"])
    a("spare part", ["phụ tùng"])
    a("BOM", ["định mức vật tư"], "bill of materials")
    a("SKU", ["mã hàng"])

    # --- Building / HVAC / utilities ---
    a("BMS", ["hệ thống quản lý tòa nhà"], "building management system")
    a("BAS", ["hệ thống tự động hóa tòa nhà"])
    a("DDC", ["điều khiển số trực tiếp"])
    a("BACnet", ["giao thức BACnet"])
    a("KNX", ["giao thức KNX"])
    a("DALI", ["điều khiển chiếu sáng DALI"])
    a("HVAC", ["điều hòa không khí"])
    a("chiller", ["máy chiller"])
    a("AHU", ["cụm xử lý không khí"], "air handling unit")
    a("FCU", ["cụm fan coil"])
    a("cooling tower", ["tháp giải nhiệt"])
    a("boiler", ["lò hơi"])
    a("steam", ["hơi"])
    a("condensate", ["nước ngưng"])
    a("compressed air", ["khí nén"])
    a("instrument air", ["khí nén dụng cụ"])
    a("plant air", ["khí nén nhà máy"])
    a("nitrogen", ["nitơ"])
    a("CIP", ["vệ sinh tại chỗ"], "clean in place")
    a("SIP", ["tiệt trùng tại chỗ"], "sterilize in place")
    a("WFI", ["nước pha chế"])
    a("RO", ["lọc thẩm thấu ngược"], "reverse osmosis")
    a("softener", ["làm mềm nước"])
    a("cooling water", ["nước giải nhiệt"])
    a("chilled water", ["nước lạnh"])
    a("hot water", ["nước nóng"])
    a("makeup water", ["nước bổ sung"])
    a("blowdown", ["xả đáy"])

    # --- Common verbs / statuses in plants ---
    a("start", ["khởi động", "chạy"])
    a("stop", ["dừng"])
    a("run", ["đang chạy"])
    a("idle", ["nghỉ / chờ"])
    a("ready", ["sẵn sàng"])
    a("busy", ["bận"])
    a("fault", ["lỗi"])
    a("alarm active", ["báo động đang có"])
    a("healthy", ["bình thường"])
    a("bypass", ["bỏ qua"])
    a("inhibit", ["cấm / ức chế"])
    a("enable bit", ["bit cho phép"])
    a("handshake", ["bắt tay tín hiệu"])
    a("trigger", ["kích"])
    a("acknowledge bit", ["bit xác nhận"])
    a("complete", ["hoàn tất"])
    a("in progress", ["đang thực hiện"])
    a("timeout", ["hết thời gian"])
    a("retry", ["thử lại"])
    a("abort", ["hủy"])
    a("hold", ["tạm giữ"])
    a("resume", ["tiếp tục"])
    a("jog", ["chạy từ từ / jog"])
    a("inch", ["nhích"])
    a("forward", ["thuận"])
    a("reverse", ["nghịch"])
    a("clockwise", ["cùng chiều kim đồng hồ"], "CW")
    a("counterclockwise", ["ngược chiều kim đồng hồ"], "CCW")
    a("upstream", ["thượng lưu / công đoạn trước"])
    a("downstream", ["hạ lưu / công đoạn sau"])
    a("infeed", ["cấp liệu vào"])
    a("outfeed", ["thải liệu ra"])
    a("buffer", ["đệm"])
    a("queue", ["hàng đợi"])
    a("tag", ["biến/tag"])
    a("address", ["địa chỉ"])
    a("memory bit", ["bit nhớ"])
    a("word", ["từ (16 bit)"])
    a("double word", ["từ kép (32 bit)"], "DWORD")
    a("real", ["số thực"])
    a("bool", ["logic Boolean"])
    a("int", ["số nguyên"])
    a("dint", ["số nguyên kép"])
    a("sint", ["số nguyên ngắn"])
    a("lint", ["số nguyên dài"])
    a("udint", ["số nguyên kép không dấu"])
    a("byte", ["byte"])
    a("array", ["mảng"])
    a("struct", ["cấu trúc"])
    a("pointer", ["con trỏ"])
    a("indirect addressing", ["địa chỉ gián tiếp"])
    a("symbolic addressing", ["địa chỉ tượng trưng"])
    a("absolute addressing", ["địa chỉ tuyệt đối"])


def _isa_tags(bag: OrderedDict[str, list[str]]) -> None:
    first = {
        "A": ("analysis", "phân tích"),
        "B": ("burner", "đốt"),
        "C": ("conductivity / current", "độ dẫn / dòng điện — tùy ngữ cảnh P&ID"),
        "D": ("density", "khối lượng riêng"),
        "E": ("voltage", "điện áp"),
        "F": ("flow", "lưu lượng"),
        "G": ("gauging / user choice", "đo chuyên biệt"),
        "H": ("hand / manual", "bằng tay"),
        "I": ("current", "dòng điện"),
        "J": ("power", "công suất"),
        "K": ("time / schedule", "thời gian"),
        "L": ("level", "mức"),
        "M": ("moisture / user", "độ ẩm"),
        "N": ("user choice", "do người dùng định nghĩa"),
        "O": ("user choice", "do người dùng định nghĩa"),
        "P": ("pressure", "áp suất"),
        "Q": ("quantity", "số lượng"),
        "R": ("radiation / ratio", "bức xạ / tỷ lệ"),
        "S": ("speed / frequency", "tốc độ / tần số"),
        "T": ("temperature", "nhiệt độ"),
        "U": ("multivariable", "đa biến"),
        "V": ("vibration / viscosity", "rung / độ nhớt"),
        "W": ("weight / force", "khối lượng / lực"),
        "X": ("unclassified", "không phân loại"),
        "Y": ("event / state", "sự kiện / trạng thái"),
        "Z": ("position / dimension", "vị trí / kích thước"),
    }
    modifiers = {
        "D": "differential / chênh",
        "F": "ratio / tỷ lệ",
        "J": "scan / quét",
        "Q": "integrate / tích phân",
        "S": "safety / an toàn",
    }
    functions = {
        "T": ("transmitter", "bộ truyền"),
        "I": ("indicator", "chỉ thị"),
        "C": ("controller", "bộ điều khiển"),
        "S": ("switch", "công tắc"),
        "A": ("alarm", "báo động"),
        "V": ("valve", "van"),
        "Y": ("relay / compute", "rơle / tính toán"),
        "R": ("recorder", "ghi"),
        "K": ("control station", "trạm điều khiển"),
        "Z": ("driver / actuator", "bộ chấp hành"),
        "E": ("element / sensor", "phần tử đo / cảm biến"),
        "G": ("glass / gauge", "kính / đồng hồ"),
        "W": ("well / sleeve", "ống bảo vệ"),
        "H": ("high", "cao"),
        "L": ("low", "thấp"),
        "M": ("middle", "trung bình"),
        "HH": ("high-high", "rất cao"),
        "LL": ("low-low", "rất thấp"),
        "SH": ("switch high", "công tắc cao"),
        "SL": ("switch low", "công tắc thấp"),
        "AH": ("alarm high", "báo cao"),
        "AL": ("alarm low", "báo thấp"),
        "C": ("controller", "bộ điều khiển"),
    }
    # Common 2–3 letter tags
    combos = [
        ("PT", "P", "T", "bộ truyền áp suất"),
        ("PIT", "P", "IT", "bộ truyền-chỉ thị áp suất"),
        ("PIC", "P", "IC", "bộ điều khiển-chỉ thị áp suất"),
        ("PICA", "P", "ICA", "điều khiển-chỉ thị-báo động áp suất"),
        ("PSH", "P", "SH", "công tắc áp suất cao"),
        ("PSL", "P", "SL", "công tắc áp suất thấp"),
        ("PSHH", "P", "SHH", "công tắc áp suất rất cao"),
        ("PSLL", "P", "SLL", "công tắc áp suất rất thấp"),
        ("PAH", "P", "AH", "báo động áp suất cao"),
        ("PAL", "P", "AL", "báo động áp suất thấp"),
        ("PI", "P", "I", "đồng hồ áp suất"),
        ("PR", "P", "R", "ghi áp suất"),
        ("PCV", "P", "CV", "van điều áp"),
        ("PV", "P", "V", "van điều khiển áp suất"),
        ("PDT", "PD", "T", "bộ truyền áp suất chênh"),
        ("PDI", "PD", "I", "chỉ thị áp suất chênh"),
        ("PDIC", "PD", "IC", "điều khiển áp suất chênh"),
        ("PDAH", "PD", "AH", "báo chênh áp cao"),
        ("PDAL", "PD", "AL", "báo chênh áp thấp"),
        ("TT", "T", "T", "bộ truyền nhiệt độ"),
        ("TE", "T", "E", "cảm biến nhiệt độ"),
        ("TI", "T", "I", "chỉ thị nhiệt độ"),
        ("TIC", "T", "IC", "bộ điều khiển nhiệt độ"),
        ("TSH", "T", "SH", "công tắc nhiệt cao"),
        ("TSL", "T", "SL", "công tắc nhiệt thấp"),
        ("TAH", "T", "AH", "báo nhiệt cao"),
        ("TAL", "T", "AL", "báo nhiệt thấp"),
        ("TW", "T", "W", "ống bảo vệ nhiệt"),
        ("TV", "T", "V", "van điều khiển nhiệt"),
        ("FT", "F", "T", "bộ truyền lưu lượng"),
        ("FE", "F", "E", "phần tử đo lưu lượng"),
        ("FI", "F", "I", "chỉ thị lưu lượng"),
        ("FIC", "F", "IC", "bộ điều khiển lưu lượng"),
        ("FQI", "F", "QI", "tổng lưu lượng / chỉ thị lượng"),
        ("FQ", "F", "Q", "tổng lưu lượng"),
        ("FSH", "F", "SH", "công tắc lưu lượng cao"),
        ("FSL", "F", "SL", "công tắc lưu lượng thấp"),
        ("FAH", "F", "AH", "báo lưu lượng cao"),
        ("FAL", "F", "AL", "báo lưu lượng thấp"),
        ("FV", "F", "V", "van điều khiển lưu lượng"),
        ("FIT", "F", "IT", "bộ truyền-chỉ thị lưu lượng"),
        ("LT", "L", "T", "bộ truyền mức"),
        ("LE", "L", "E", "cảm biến mức"),
        ("LI", "L", "I", "chỉ thị mức"),
        ("LIC", "L", "IC", "bộ điều khiển mức"),
        ("LSH", "L", "SH", "công tắc mức cao"),
        ("LSL", "L", "SL", "công tắc mức thấp"),
        ("LSHH", "L", "SHH", "công tắc mức rất cao"),
        ("LSLL", "L", "SLL", "công tắc mức rất thấp"),
        ("LAH", "L", "AH", "báo mức cao"),
        ("LAL", "L", "AL", "báo mức thấp"),
        ("LG", "L", "G", "kính mức"),
        ("LV", "L", "V", "van điều khiển mức"),
        ("LIT", "L", "IT", "bộ truyền-chỉ thị mức"),
        ("AT", "A", "T", "bộ truyền phân tích"),
        ("AE", "A", "E", "đầu đo phân tích"),
        ("AI", "A", "I", "chỉ thị phân tích"),
        ("AIC", "A", "IC", "bộ điều khiển phân tích"),
        ("ASH", "A", "SH", "công tắc phân tích cao"),
        ("ASL", "A", "SL", "công tắc phân tích thấp"),
        ("WT", "W", "T", "bộ truyền cân"),
        ("WI", "W", "I", "chỉ thị cân"),
        ("WIC", "W", "IC", "bộ điều khiển cân"),
        ("ZS", "Z", "S", "công tắc vị trí"),
        ("ZT", "Z", "T", "bộ truyền vị trí"),
        ("ZI", "Z", "I", "chỉ thị vị trí"),
        ("ZSC", "Z", "SC", "công tắc vị trí đóng"),
        ("ZSO", "Z", "SO", "công tắc vị trí mở"),
        ("ZSH", "Z", "SH", "công tắc vị trí cao"),
        ("ZSL", "Z", "SL", "công tắc vị trí thấp"),
        ("ST", "S", "T", "bộ truyền tốc độ"),
        ("SI", "S", "I", "chỉ thị tốc độ"),
        ("SIC", "S", "IC", "bộ điều khiển tốc độ"),
        ("SSH", "S", "SH", "công tắc tốc độ cao"),
        ("SSL", "S", "SL", "công tắc tốc độ thấp"),
        ("VT", "V", "T", "bộ truyền rung"),
        ("VI", "V", "I", "chỉ thị rung"),
        ("VSH", "V", "SH", "công tắc rung cao"),
        ("IT", "I", "T", "bộ truyền dòng điện"),
        ("II", "I", "I", "chỉ thị dòng"),
        ("ET", "E", "T", "bộ truyền điện áp"),
        ("EI", "E", "I", "chỉ thị điện áp"),
        ("JT", "J", "T", "bộ truyền công suất"),
        ("JI", "J", "I", "chỉ thị công suất"),
        ("HS", "H", "S", "công tắc tay"),
        ("HSW", "H", "SW", "công tắc chọn tay"),
        ("HSLL", "H", "SLL", "nút dừng / công tắc tay thấp"),
        ("FY", "F", "Y", "bộ tính/rơle lưu lượng"),
        ("PY", "P", "Y", "bộ tính/rơle áp suất"),
        ("TY", "T", "Y", "bộ tính/rơle nhiệt độ"),
        ("LY", "L", "Y", "bộ tính/rơle mức"),
        ("XV", "X", "V", "van on-off (unclassified)"),
        ("HV", "H", "V", "van tay"),
        ("FV", "F", "V", "van điều khiển lưu lượng"),
        ("TV", "T", "V", "van điều khiển nhiệt"),
        ("LV", "L", "V", "van điều khiển mức"),
        ("PV", "P", "V", "van điều khiển áp"),
        ("SDV", "S", "DV", "van đóng khẩn cấp / shutdown valve"),
        ("ESD valve", "E", "SD", "van shutdown khẩn cấp"),
        ("RO", "R", "O", "tấm orifice hạn chế"),
    ]
    for tag, _var, _fn, vi in combos:
        _add(
            bag,
            tag,
            [vi, f"ký hiệu ISA-5.1: {tag}"],
        )
    for letter, (en, vi) in first.items():
        _add(bag, f"ISA {letter}", [f"chữ đầu ISA-5.1: {en} — {vi}"])
    for letter, vi in modifiers.items():
        _add(bag, f"ISA modifier {letter}", [f"ký tự bổ nghĩa ISA-5.1: {vi}"])
    seen_fn: set[str] = set()
    for letter, val in functions.items():
        if letter in seen_fn:
            continue
        seen_fn.add(letter)
        if isinstance(val, tuple):
            _add(bag, f"ISA function {letter}", [f"chức năng ISA-5.1: {val[0]} — {val[1]}"])


def _expand_instruments(bag: OrderedDict[str, list[str]]) -> None:
    quantities = [
        ("pressure", "áp suất"),
        ("differential pressure", "áp suất chênh"),
        ("temperature", "nhiệt độ"),
        ("flow", "lưu lượng"),
        ("mass flow", "lưu lượng khối lượng"),
        ("volume flow", "lưu lượng thể tích"),
        ("level", "mức"),
        ("density", "khối lượng riêng"),
        ("specific gravity", "tỷ trọng"),
        ("viscosity", "độ nhớt"),
        ("humidity", "độ ẩm"),
        ("relative humidity", "độ ẩm tương đối"),
        ("dew point", "điểm sương"),
        ("pH", "pH"),
        ("conductivity", "độ dẫn điện"),
        ("turbidity", "độ đục"),
        ("dissolved oxygen", "oxy hòa tan"),
        ("chlorine", "clo"),
        ("vibration", "rung"),
        ("speed", "tốc độ"),
        ("velocity", "vận tốc"),
        ("acceleration", "gia tốc"),
        ("position", "vị trí"),
        ("displacement", "dịch chuyển"),
        ("angle", "góc"),
        ("torque", "moment xoắn"),
        ("force", "lực"),
        ("load", "tải"),
        ("weight", "khối lượng"),
        ("current", "dòng điện"),
        ("voltage", "điện áp"),
        ("power", "công suất"),
        ("energy", "năng lượng"),
        ("frequency", "tần số"),
        ("RPM", "vòng/phút"),
        ("vacuum", "chân không"),
        ("absolute pressure", "áp suất tuyệt đối"),
        ("gauge pressure", "áp suất đồng hồ"),
        ("moisture", "độ ẩm vật liệu"),
        ("concentration", "nồng độ"),
        ("opacity", "độ mờ"),
        ("color", "màu"),
        ("thickness", "chiều dày"),
        ("width", "chiều rộng"),
        ("length", "chiều dài"),
        ("diameter", "đường kính"),
        ("leak", "rò rỉ"),
        ("gas", "khí"),
        ("smoke", "khói"),
        ("flame", "ngọn lửa"),
        ("proximity", "tiệm cận"),
        ("presence", "hiện diện"),
    ]
    devices = [
        ("sensor", "cảm biến {}"),
        ("transmitter", "bộ truyền {}"),
        ("transducer", "bộ biến đổi {}"),
        ("switch", "công tắc {}"),
        ("gauge", "đồng hồ {}"),
        ("indicator", "bộ chỉ thị {}"),
        ("controller", "bộ điều khiển {}"),
        ("recorder", "bộ ghi {}"),
        ("alarm", "báo động {}"),
        ("meter", "đồng hồ đo {}"),
        ("probe", "đầu dò {}"),
        ("detector", "đầu báo {}"),
        ("element", "phần tử đo {}"),
        ("converter", "bộ đổi {}"),
        ("monitor", "bộ giám sát {}"),
        ("analyzer", "máy phân tích {}"),
        ("calibrator", "máy hiệu chuẩn {}"),
        ("display", "bộ hiển thị {}"),
        ("logger", "bộ ghi dữ liệu {}"),
        ("transmitter housing", "vỏ transmitter {}"),
    ]
    for q_en, q_vi in quantities:
        _add(bag, q_en, [q_vi])
        for d_en, d_vi in devices:
            _add(bag, f"{q_en} {d_en}", [d_vi.format(q_vi)])

    extras = [
        ("high pressure", "áp suất cao"),
        ("low pressure", "áp suất thấp"),
        ("high temperature", "nhiệt độ cao"),
        ("low temperature", "nhiệt độ thấp"),
        ("high level", "mức cao"),
        ("low level", "mức thấp"),
        ("high flow", "lưu lượng cao"),
        ("low flow", "lưu lượng thấp"),
        ("high alarm", "báo động cao"),
        ("low alarm", "báo động thấp"),
        ("high-high alarm", "báo động rất cao"),
        ("low-low alarm", "báo động rất thấp"),
        ("process alarm", "báo động quá trình"),
        ("system alarm", "báo động hệ thống"),
        ("communication alarm", "báo động mất truyền thông"),
        ("sensor fail", "hỏng cảm biến"),
        ("wire break", "đứt dây"),
        ("out of range", "ra ngoài dải"),
        ("bad quality", "chất lượng tín hiệu xấu"),
        ("forced value", "giá trị bị force"),
        ("simulated value", "giá trị mô phỏng"),
        ("substitute value", "giá trị thay thế"),
        ("default value", "giá trị mặc định"),
        ("min value", "giá trị nhỏ nhất"),
        ("max value", "giá trị lớn nhất"),
        ("clamp", "kẹp giới hạn"),
        ("rate limit", "giới hạn tốc độ biến thiên"),
        ("ramp", "tăng/giảm dần"),
        ("ramp up", "tăng dần"),
        ("ramp down", "giảm dần"),
        ("soft start time", "thời gian khởi động mềm"),
        ("accel time", "thời gian tăng tốc"),
        ("decel time", "thời gian hãm"),
        ("skip frequency", "tần số bỏ qua (cộng hưởng)"),
        ("boost", "bù mômen / boost"),
        ("slip compensation", "bù độ trượt"),
        ("brake time", "thời gian hãm"),
        ("DC brake", "hãm DC"),
        ("flux braking", "hãm thông lượng"),
        ("flying start", "bắt tốc đang quay"),
        ("catch on the fly", "bắt tốc đang quay"),
        ("PID sleep", "PID ngủ khi lưu lượng thấp"),
        ("pipe fill", "chế độ đổ ống"),
        ("multi-pump", "điều khiển nhiều bơm"),
        ("lead-lag pump", "bơm chính-phụ"),
        ("alternating pump", "luân phiên bơm"),
        ("duty pump", "bơm chính"),
        ("standby pump", "bơm dự phòng"),
        ("jockey pump", "bơm jockey"),
        ("booster pump", "bơm tăng áp"),
        ("centrifugal pump", "bơm ly tâm"),
        ("positive displacement pump", "bơm thể tích"),
        ("diaphragm pump", "bơm màng"),
        ("peristaltic pump", "bơm nhu động"),
        ("dosing pump", "bơm định lượng"),
        ("vacuum pump", "bơm chân không"),
        ("blower", "máy thổi"),
        ("fan", "quạt"),
        ("damper", "van gió"),
        ("louver", "lá sách"),
        ("heater", "điện trở nhiệt / bộ gia nhiệt"),
        ("immersion heater", "điện trở nhúng"),
        ("band heater", "điện trở đai"),
        ("cartridge heater", "điện trở ống"),
        ("tracing", "gia nhiệt đường ống"),
        ("insulation", "cách nhiệt / cách điện"),
        ("cladding", "vỏ bọc"),
        ("gasket", "gioăng"),
        ("O-ring", "vòng O"),
        ("seal", "phớt"),
        ("mechanical seal", "phớt cơ khí"),
        ("packing gland", "tuyến phớt"),
        ("bearing housing", "vỏ ổ trục"),
        ("shaft", "trục"),
        ("impeller", "cánh quạt / cánh bơm"),
        ("volute", "xoắn ốc bơm"),
        ("NPSH", "cột áp hút tịnh"),
        ("cavitation", "bọt khí xâm thực"),
        ("water hammer", "va đập thủy lực"),
        ("surge", "xung áp"),
        ("slug flow", "dòng slug"),
        ("two-phase flow", "dòng hai pha"),
        ("laminar flow", "dòng tầng"),
        ("turbulent flow", "dòng rối"),
        ("Reynolds number", "số Reynolds"),
        ("setpoint ramping", "tăng dần giá trị đặt"),
        ("bumpless transfer", "chuyển chế độ không sốc"),
        ("tracking", "bám (tracking)"),
        ("initialization", "khởi tạo"),
        ("anti-reset windup", "chống bão hòa tích phân"),
        ("gap control", "điều khiển khe"),
        ("time-proportioning", "điều khiển tỷ lệ theo thời gian"),
        ("duty cycle", "hệ số đóng"),
        ("cycle time", "chu kỳ"),
    ]
    for en, vi in extras:
        _add(bag, en, [vi])


def _electrical_expand(bag: OrderedDict[str, list[str]]) -> None:
    sizes = ["0.75 kW", "1.5 kW", "2.2 kW", "3.7 kW", "5.5 kW", "7.5 kW", "11 kW", "15 kW", "18.5 kW", "22 kW", "30 kW", "37 kW", "45 kW", "55 kW", "75 kW", "90 kW", "110 kW", "132 kW", "160 kW", "200 kW"]
    for s in sizes:
        _add(bag, f"{s} motor", [f"động cơ {s}"])
        _add(bag, f"{s} VFD", [f"biến tần {s}"])
        _add(bag, f"{s} inverter", [f"biến tần {s}"])

    voltages = [
        ("24 VDC", "24 VDC"),
        ("48 VDC", "48 VDC"),
        ("110 VAC", "110 VAC"),
        ("220 VAC", "220 VAC"),
        ("380 VAC", "380 VAC"),
        ("400 VAC", "400 VAC"),
        ("415 VAC", "415 VAC"),
        ("690 VAC", "690 VAC"),
    ]
    for en, vi in voltages:
        _add(bag, en, [vi])
        _add(bag, f"{en} supply", [f"nguồn {vi}"])

    wires = [
        ("AWG", "cỡ dây AWG"),
        ("AWG 14", "dây AWG 14"),
        ("AWG 16", "dây AWG 16"),
        ("AWG 18", "dây AWG 18"),
        ("AWG 22", "dây AWG 22"),
        ("0.5 mm2", "dây 0.5 mm²"),
        ("0.75 mm2", "dây 0.75 mm²"),
        ("1.0 mm2", "dây 1.0 mm²"),
        ("1.5 mm2", "dây 1.5 mm²"),
        ("2.5 mm2", "dây 2.5 mm²"),
        ("4 mm2", "dây 4 mm²"),
        ("6 mm2", "dây 6 mm²"),
        ("10 mm2", "dây 10 mm²"),
        ("16 mm2", "dây 16 mm²"),
        ("25 mm2", "dây 25 mm²"),
        ("35 mm2", "dây 35 mm²"),
        ("50 mm2", "dây 50 mm²"),
        ("70 mm2", "dây 70 mm²"),
        ("95 mm2", "dây 95 mm²"),
        ("120 mm2", "dây 120 mm²"),
        ("150 mm2", "dây 150 mm²"),
        ("185 mm2", "dây 185 mm²"),
        ("240 mm2", "dây 240 mm²"),
    ]
    for en, vi in wires:
        _add(bag, en, [vi])

    modules = []
    for n in (8, 16, 32):
        modules += [
            (f"{n} DI", f"mô-đun {n} ngõ vào số"),
            (f"{n} DO", f"mô-đun {n} ngõ ra số"),
            (f"{n}-point digital input", f"mô-đun {n} ngõ vào số"),
            (f"{n}-point digital output", f"mô-đun {n} ngõ ra số"),
        ]
    for n in (2, 4, 8):
        modules += [
            (f"{n} AI", f"mô-đun {n} ngõ vào analog"),
            (f"{n} AO", f"mô-đun {n} ngõ ra analog"),
            (f"{n}-channel analog input", f"mô-đun {n} kênh analog vào"),
            (f"{n}-channel analog output", f"mô-đun {n} kênh analog ra"),
        ]
    for en, vi in modules:
        _add(bag, en, [vi])

    rack = [
        ("CPU", "bộ xử lý trung tâm"),
        ("CPU module", "mô-đun CPU"),
        ("power module", "mô-đun nguồn"),
        ("communication module", "mô-đun truyền thông"),
        ("remote I/O", "I/O từ xa"),
        ("distributed I/O", "I/O phân tán"),
        ("expansion module", "mô-đun mở rộng"),
        ("backplane", "bus nền"),
        ("rack", "giá cắm mô-đun"),
        ("slot", "khe cắm"),
        ("hot swap", "rút cắm nóng"),
        ("redundant CPU", "CPU dư thừa"),
        ("redundant power", "nguồn dư thừa"),
        ("media redundancy", "dư thừa đường truyền"),
        ("clock memory", "byte xung clock"),
        ("system memory", "bộ nhớ hệ thống"),
        ("load memory", "bộ nhớ nạp"),
        ("work memory", "bộ nhớ làm việc"),
        ("retentive memory", "bộ nhớ retain"),
        ("memory card", "thẻ nhớ"),
        ("MMC", "thẻ MMC"),
        ("SD card", "thẻ SD"),
        ("firmware", "firmware"),
        ("hardware configuration", "cấu hình phần cứng"),
        ("device name", "tên thiết bị Profinet"),
        ("IP address", "địa chỉ IP"),
        ("PROFINET name", "tên thiết bị Profinet"),
        ("GSD file", "file mô tả thiết bị"),
        ("EDS file", "file EDS (EtherNet/IP)"),
        ("ESI file", "file ESI (EtherCAT)"),
        ("XML", "XML"),
        ("CSV", "CSV"),
        ("JSON", "JSON"),
        ("SQL", "SQL"),
        ("database", "cơ sở dữ liệu"),
        ("ODBC", "ODBC"),
        ("CSV logging", "ghi log CSV"),
        ("trend", "đồ thị xu hướng"),
        ("historical data", "dữ liệu lịch sử"),
        ("event log", "nhật ký sự kiện"),
        ("audit trail", "nhật ký kiểm toán"),
        ("user management", "quản lý người dùng"),
        ("access level", "cấp truy cập"),
        ("password", "mật khẩu"),
        ("screen", "màn hình"),
        ("popup", "cửa sổ popup"),
        ("faceplate", "mặt điều khiển đối tượng"),
        ("symbol library", "thư viện symbol"),
        ("animation", "hoạt họa"),
        ("visibility", "ẩn/hiện"),
        ("color change", "đổi màu theo trạng thái"),
        ("navigation", "điều hướng màn hình"),
        ("header", "đầu trang"),
        ("footer", "chân trang"),
        ("alarm banner", "dải báo động"),
        ("alarm list", "danh sách báo động"),
        ("recipe screen", "màn hình công thức"),
        ("login", "đăng nhập"),
        ("logout", "đăng xuất"),
        ("operator", "vận hành viên"),
        ("engineer", "kỹ sư"),
        ("supervisor", "giám sát"),
        ("administrator", "quản trị"),
        ("guest", "khách"),
    ]
    for en, vi in rack:
        _add(bag, en, [vi])


def _general_vocab(bag: OrderedDict[str, list[str]]) -> None:
    """High-frequency general EN–VI plus engineering English."""
    pairs = """
a|một / một cái
an|một
the|cái / các (mạo từ)
and|và
or|hoặc
but|nhưng
if|nếu
then|thì / sau đó
else|nếu không
when|khi
while|trong khi
because|bởi vì
so|vì vậy
not|không
yes|có
no|không
please|xin vui lòng
thank you|cảm ơn
hello|xin chào
goodbye|tạm biệt
error|lỗi
warning|cảnh báo
information|thông tin
help|trợ giúp
settings|cài đặt
configuration|cấu hình
option|tùy chọn
parameter|tham số
value|giá trị
name|tên
type|loại
status|trạng thái
state|trạng thái
mode|chế độ
level|mức
high|cao
low|thấp
medium|trung bình
on|bật
off|tắt
open|mở
close|đóng
closed|đã đóng
opened|đã mở
true|đúng
false|sai
ok|đồng ý
cancel|hủy
save|lưu
load|tải
delete|xóa
edit|sửa
add|thêm
remove|gỡ
update|cập nhật
upgrade|nâng cấp
install|cài đặt
uninstall|gỡ cài
search|tìm kiếm
find|tìm
replace|thay thế
copy|sao chép
paste|dán
cut|cắt
undo|hoàn tác
redo|làm lại
print|in
export|xuất
import|nhập
file|tệp
folder|thư mục
path|đường dẫn
network|mạng
server|máy chủ
client|máy khách
user|người dùng
password|mật khẩu
username|tên đăng nhập
language|ngôn ngữ
english|tiếng Anh
vietnamese|tiếng Việt
chinese|tiếng Trung
time|thời gian
date|ngày
hour|giờ
minute|phút
second|giây
day|ngày
week|tuần
month|tháng
year|năm
today|hôm nay
yesterday|hôm qua
tomorrow|ngày mai
now|bây giờ
before|trước
after|sau
left|trái
right|phải
up|lên
down|xuống
front|trước
back|sau
inside|bên trong
outside|bên ngoài
input|đầu vào
output|đầu ra
device|thiết bị
machine|máy
system|hệ thống
process|quá trình
production|sản xuất
factory|nhà máy
plant|nhà máy / xưởng
workshop|xưởng
line|dây chuyền
station|trạm
operator|công nhân vận hành
technician|kỹ thuật viên
engineer|kỹ sư
manager|quản lý
maintenance|bảo trì
repair|sửa chữa
replace part|thay thế linh kiện
inspect|kiểm tra
test|thử nghiệm
measure|đo
calibrate|hiệu chuẩn
adjust|chỉnh
tighten|siết
loosen|nới
clean|vệ sinh
lubricate|bôi trơn
oil|dầu
grease|mỡ
water|nước
air|không khí
gas|khí
steam|hơi
electricity|điện
power|nguồn / công suất
energy|năng lượng
voltage|điện áp
current|dòng điện
resistance|điện trở
frequency|tần số
temperature|nhiệt độ
pressure|áp suất
speed|tốc độ
force|lực
weight|trọng lượng
size|kích thước
length|chiều dài
width|chiều rộng
height|chiều cao
depth|chiều sâu
diameter|đường kính
radius|bán kính
area|diện tích
volume|thể tích
mass|khối lượng
density|khối lượng riêng
unit|đơn vị
meter|mét
millimeter|milimét
centimeter|centimét
kilometer|kilômét
inch|inch
foot|foot
yard|yard
gram|gam
kilogram|kilôgam
ton|tấn
liter|lít
milliliter|mililít
second|giây
celsius|độ C
fahrenheit|độ F
pascal|pascal
bar|bar
psi|psi
newton|newton
watt|watt
ampere|ampe
volt|vôn
ohm|ôm
hertz|hertz
percent|phần trăm
piece|cái
set|bộ
box|hộp
pallet|pallet
carton|thùng carton
label|nhãn
manual|sách hướng dẫn
drawing|bản vẽ
diagram|sơ đồ
schematic|sơ đồ nguyên lý
layout|bố trí
specification|đặc tả
datasheet|bảng thông số
certificate|giấy chứng nhận
warranty|bảo hành
invoice|hóa đơn
order|đơn hàng
delivery|giao hàng
stock|tồn kho
warehouse|kho
inventory|hàng tồn
supplier|nhà cung cấp
customer|khách hàng
quality|chất lượng
safety|an toàn
danger|nguy hiểm
caution|chú ý
notice|lưu ý
forbidden|cấm
required|bắt buộc
optional|tùy chọn
standard|tiêu chuẩn
custom|tùy chỉnh
automatic|tự động
manual mode|chế độ tay
local|tại chỗ
remote|từ xa
online|trực tuyến
offline|ngoại tuyến
connected|đã kết nối
disconnected|mất kết nối
available|sẵn có
unavailable|không sẵn có
enabled|đã bật
disabled|đã tắt
active|đang hoạt động
inactive|không hoạt động
busy|bận
idle|rảnh
running|đang chạy
stopped|đã dừng
paused|tạm dừng
failed|thất bại
success|thành công
complete|hoàn thành
incomplete|chưa hoàn thành
valid|hợp lệ
invalid|không hợp lệ
minimum|tối thiểu
maximum|tối đa
average|trung bình
total|tổng
count|số đếm
number|số
quantity|số lượng
amount|số lượng / số tiền
price|giá
cost|chi phí
new|mới
old|cũ
good|tốt
bad|xấu
normal|bình thường
abnormal|bất thường
stable|ổn định
unstable|không ổn định
fast|nhanh
slow|chậm
increase|tăng
decrease|giảm
start up|khởi động
shut down|tắt máy
turn on|bật
turn off|tắt
switch on|bật
switch off|tắt
press|nhấn
release|nhả
hold|giữ
rotate|xoay
move|di chuyển
lift|nâng
lower|hạ
push|đẩy
pull|kéo
insert|lắp vào
extract|rút ra
install device|lắp thiết bị
remove device|tháo thiết bị
connect|kết nối
disconnect|ngắt kết nối
check|kiểm tra
confirm|xác nhận
select|chọn
enter|nhập
exit|thoát
return|quay lại
next|tiếp
previous|trước
first|đầu tiên
last|cuối cùng
all|tất cả
none|không có
other|khác
same|giống
different|khác
example|ví dụ
note|ghi chú
remark|nhận xét
problem|vấn đề
solution|giải pháp
cause|nguyên nhân
effect|ảnh hưởng
result|kết quả
report|báo cáo
record|ghi nhận
log|nhật ký
history|lịch sử
backup|sao lưu
restore|khôi phục
reset default|về mặc định
factory reset|khôi phục xuất xưởng
version|phiên bản
revision|lần sửa
model|model
serial|số seri
manufacturer|nhà sản xuất
brand|hãng
made in|sản xuất tại
origin|xuất xứ
country|quốc gia
city|thành phố
address|địa chỉ
phone|điện thoại
email|thư điện tử
website|trang web
company|công ty
department|phòng ban
project|dự án
contract|hợp đồng
schedule|lịch
deadline|hạn chót
delay|trễ
early|sớm
late|muộn
urgent|khẩn
important|quan trọng
necessary|cần thiết
possible|có thể
impossible|không thể
easy|dễ
difficult|khó
simple|đơn giản
complex|phức tạp
correct|đúng
incorrect|sai
accurate|chính xác
approximate|xấp xỉ
enough|đủ
too much|quá nhiều
too little|quá ít
empty|rỗng
full|đầy
half|một nửa
double|gấp đôi
triple|gấp ba
zero|không
one|một
two|hai
three|ba
four|bốn
five|năm
six|sáu
seven|bảy
eight|tám
nine|chín
ten|mười
hundred|trăm
thousand|nghìn
million|triệu
color|màu
red|đỏ
green|xanh lá
blue|xanh dương
yellow|vàng
orange|cam
white|trắng
black|đen
gray|xám
brown|nâu
metal|kim loại
steel|thép
stainless steel|thép không gỉ
aluminum|nhôm
copper|đồng
plastic|nhựa
rubber|cao su
glass|thủy tinh
wood|gỗ
paper|giấy
paint|sơn
rust|gỉ
corrosion|ăn mòn
wear|mòn
crack|nứt
leakage|rò
noise|ồn / nhiễu
vibration|rung
heat|nhiệt
cold|lạnh
hot|nóng
wet|ướt
dry|khô
dirty|bẩn
cleanliness|độ sạch
dust|bụi
oil leak|rò dầu
air leak|rò khí
water leak|rò nước
short circuit|ngắn mạch
open circuit|hở mạch
overload|quá tải
overheat|quá nhiệt
breakdown|hỏng hóc
failure|sự cố
fault code|mã lỗi
troubleshooting|xử lý sự cố
root cause|nguyên nhân gốc
action|hành động
prevent|phòng ngừa
improve|cải thiện
optimize|tối ưu
reduce|giảm
increase output|tăng sản lượng
save energy|tiết kiệm năng lượng
environment|môi trường
waste|chất thải
recycle|tái chế
emission|khí thải
document|tài liệu
procedure|quy trình
instruction|hướng dẫn
training|đào tạo
skill|kỹ năng
experience|kinh nghiệm
knowledge|kiến thức
work|công việc
job|công việc
shift|ca
overtime|tăng ca
break|nghỉ giải lao
meeting|cuộc họp
team|nhóm
person|người
people|mọi người
I|tôi
you|bạn
he|anh ấy
she|cô ấy
we|chúng tôi
they|họ
this|cái này
that|cái đó
these|những cái này
those|những cái đó
what|gì
who|ai
where|ở đâu
why|tại sao
how|như thế nào
how many|bao nhiêu
how much|bao nhiêu
which|cái nào
can|có thể
must|phải
should|nên
may|có thể
need|cần
want|muốn
use|dùng
make|làm
do|làm
get|lấy
give|đưa
take|lấy
put|đặt
keep|giữ
let|để
show|chỉ / hiện
see|thấy
look|nhìn
listen|nghe
read|đọc
write|viết
speak|nói
understand|hiểu
know|biết
think|nghĩ
remember|nhớ
forget|quên
wait|đợi
come|đến
go|đi
leave|rời
arrive|tới
send|gửi
receive|nhận
buy|mua
sell|bán
pay|trả
cost|tốn
change|thay đổi
compare|so sánh
choose|chọn
decide|quyết định
plan|kế hoạch
prepare|chuẩn bị
start work|bắt đầu làm
finish|kết thúc
continue|tiếp tục
stop work|dừng việc
try|thử
fail|thất bại
succeed|thành công
allow|cho phép
forbid|cấm
protect|bảo vệ
support|hỗ trợ
control|điều khiển
monitor|giám sát
operate|vận hành
design|thiết kế
build|xây dựng
assemble|lắp ráp
disassemble|tháo rời
commission|đưa vào vận hành
handover|bàn giao
accept|nghiệm thu
reject|từ chối
approve|phê duyệt
sign|ký
stamp|đóng dấu
attach|đính kèm
download file|tải xuống
upload file|tải lên
sync|đồng bộ
refresh|làm mới
restart|khởi động lại
reboot|khởi động lại
shutdown|tắt
sleep|ngủ
wake|đánh thức
lock|khóa
unlock|mở khóa
key|chìa / phím
button|nút
switch|công tắc
knob|núm vặn
handle|tay nắm
cover|nắp
door|cửa
window|cửa sổ
table|bàn
chair|ghế
tool|dụng cụ
wrench|cờ lê
screwdriver|tua vít
plier|kìm
hammer|búa
drill|máy khoan
grinder|máy mài
welder|máy hàn
soldering iron|mỏ hàn
multimeter|đồng hồ vạn năng
tape|băng keo
glue|keo
screw|ốc vít
bolt|bu lông
nut|đai ốc
washer|long đền
pin|chốt
clip|kẹp
spring|lò xo
pipe|ống
tube|ống
hose|ống mềm
tank|bồn
vessel|bình áp lực
pump|bơm
valve|van
motor|động cơ
fan|quạt
filter|lọc
cable|cáp
wire|dây
connector|đầu nối
plug|phích cắm
socket|ổ cắm
lamp|đèn
light|ánh sáng / đèn
sensor|cảm biến
controller|bộ điều khiển
computer|máy tính
software|phần mềm
hardware|phần cứng
program|chương trình
code|mã
data|dữ liệu
database|cơ sở dữ liệu
message|thông báo
signal|tín hiệu
noise filter|lọc nhiễu
ground|tiếp địa / mass
earth|đất
neutral wire|dây trung tính
live wire|dây nóng
phase wire|dây pha
cable tray|máng cáp
junction box|hộp nối
panel board|tủ điện
circuit|mạch
loop|vòng
channel|kênh
port|cổng
protocol|giao thức
timeout error|lỗi hết thời gian
checksum|mã kiểm
parity error|lỗi chẵn lẻ
CRC|mã CRC
packet|gói tin
frame|khung
byte order|thứ tự byte
big endian|big-endian
little endian|little-endian
register|thanh ghi
bit|bit
word address|địa chỉ word
mapping|ánh xạ
scaling factor|hệ số đổi thang
offset value|giá trị offset
gain|hệ số khuếch đại
bias|độ lệch
threshold|ngưỡng
limit|giới hạn
range check|kiểm tra dải
plausibility|tính hợp lý
debounce|chống dội
filter time|thời gian lọc
on delay|trễ kéo
off delay|trễ nhả
pulse width|độ rộng xung
period|chu kỳ
duty|chu kỳ đóng
frequency setpoint|tần số đặt
speed setpoint|tốc độ đặt
torque limit|giới hạn moment
current limit|giới hạn dòng
voltage limit|giới hạn áp
temperature limit|giới hạn nhiệt
pressure limit|giới hạn áp suất
interlock condition|điều kiện liên động
start condition|điều kiện khởi động
stop condition|điều kiện dừng
emergency|khẩn cấp
safe|an toàn
unsafe|không an toàn
hazard|mối nguy
risk|rủi ro
accident|tai nạn
injury|chấn thương
first aid|sơ cứu
fire|cháy
extinguisher|bình chữa cháy
evacuation|sơ tán
assembly point|điểm tập kết
permit to work|giấy phép làm việc
hot work|công việc nóng
confined space|không gian hạn chế
working at height|làm việc trên cao
electrical work|công việc điện
isolation|cô lập
lock|khóa
tag|thẻ
try out|thử xác nhận đã mất nguồn
zero energy|năng lượng zero
stored energy|năng lượng tích
capacitor discharge|xả tụ
""".strip().splitlines()
    for line in pairs:
        if "|" not in line:
            continue
        en, vi = line.split("|", 1)
        senses = [s.strip() for s in vi.split("/") if s.strip()]
        _add(bag, en.strip(), senses)


def _more_automation(bag: OrderedDict[str, list[str]]) -> None:
    extra = """
I0.0|ngõ vào Siemens I0.0
Q0.0|ngõ ra Siemens Q0.0
M0.0|bit nhớ Siemens M0.0
MW|word nhớ Siemens (MWxx)
MD|double word nhớ Siemens
DBX|bit trong data block
DBW|word trong data block
DBD|double word trong data block
PIW|peripheral input word (analog)
PQW|peripheral output word (analog)
PEW|từ PEW analog Siemens
TIA|Totally Integrated Automation
S7-1200|PLC Siemens S7-1200
S7-1500|PLC Siemens S7-1500
S7-300|PLC Siemens S7-300
S7-400|PLC Siemens S7-400
ET200SP|I/O phân tán Siemens ET200SP
ET200MP|I/O phân tán Siemens ET200MP
ET200S|I/O phân tán Siemens ET200S
LOGO!|PLC/rơle lập trình Siemens LOGO!
S7-200|PLC Siemens S7-200
Smart 200|PLC Siemens S7-200 SMART
G120|biến tần Siemens SINAMICS G120
G120C|biến tần Siemens G120C
V20|biến tần Siemens SINAMICS V20
S120|servo/drive Siemens SINAMICS S120
KTP700|màn hình Siemens KTP700
TP1200|màn hình Siemens TP1200
Comfort Panel|màn hình Siemens Comfort
Unified Comfort|màn hình WinCC Unified Comfort
CompactLogix|PLC Rockwell CompactLogix
ControlLogix|PLC Rockwell ControlLogix
MicroLogix|PLC Rockwell MicroLogix
Micro800|PLC Rockwell Micro800
SLC 500|PLC Allen-Bradley SLC 500
PLC-5|PLC Allen-Bradley PLC-5
PowerFlex|dòng biến tần Rockwell PowerFlex
Kinetix|dòng servo Rockwell Kinetix
Point I/O|I/O phân tán Rockwell POINT I/O
Flex I/O|I/O phân tán Rockwell FLEX I/O
PanelView|màn hình Rockwell PanelView
N7|file integer RSLogix 500
B3|file bit RSLogix 500
T4|file timer RSLogix 500
C5|file counter RSLogix 500
F8|file float RSLogix 500
O:|file output RSLogix
I:|file input RSLogix
L5X|file xuất chương trình Studio 5000
ACD|file dự án Studio 5000
FX5U|PLC Mitsubishi FX5U
Q series|PLC Mitsubishi Q
iQ-R|PLC Mitsubishi iQ-R
FR-E800|biến tần Mitsubishi FR-E800
FR-D700|biến tần Mitsubishi FR-D700
GOT|màn hình Mitsubishi GOT
NJ/NX|PLC Omron NJ/NX
CP1|PLC Omron CP1
CJ2|PLC Omron CJ2
MX2|biến tần Omron MX2
M1|PLC Schneider Modicon M1 / TM
M221|PLC Schneider Modicon M221
M241|PLC Schneider Modicon M241
M251|PLC Schneider Modicon M251
M340|PLC Schneider Modicon M340
M580|PLC Schneider Modicon M580
ATV|biến tần Schneider Altivar
ATV320|biến tần Altivar 320
ATV630|biến tần Altivar 630
Magelis|màn hình Schneider Magelis
Twido|PLC Schneider Twido
FX|PLC Mitsubishi FX
KV|PLC Keyence KV
KV-8000|PLC Keyence KV-8000
FP0|PLC Panasonic FP0
FP7|PLC Panasonic FP7
XGB|PLC LS XGB
XGK|PLC LS XGK
XGI|PLC LS XGI
iQ-F|PLC Mitsubishi iQ-F
CX-One|bộ phần mềm Omron CX-One
CX-Designer|phần mềm HMI Omron
NB series|màn hình Omron NB
NA series|màn hình Omron NA
CP1H|PLC Omron CP1H
CP2E|PLC Omron CP2E
1S servo|servo Omron 1S
G5 servo|servo Omron G5
MR-J4|servo Mitsubishi MR-J4
MR-JE|servo Mitsubishi MR-JE
MR-J5|servo Mitsubishi MR-J5
QD75|module motion Mitsubishi
FX5-40SSC|module servo Mitsubishi
S7 address|địa chỉ Siemens
absolute address|địa chỉ tuyệt đối
symbolic tag|tag tượng trưng
PLC tag|tag PLC
HMI tag|tag HMI
indirect tag|tag gián tiếp
array tag|tag mảng
alias tag|tag alias
consumed tag|tag consumed (Logix)
produced tag|tag produced (Logix)
MSG path|đường dẫn message
CIP path|đường dẫn CIP
slot number|số khe
rack number|số rack
channel number|số kênh
node number|số node
station number|số trạm
unit number|số unit
drop number|số drop
remote rack|rack từ xa
local rack|rack local
adapter|adapter mạng I/O
scanner|scanner mạng (master)
master|trạm chủ
slave|trạm tớ
publisher|bên phát
subscriber|bên thu
cyclic data|dữ liệu cyclic
acyclic data|dữ liệu acyclic
process image|ảnh quá trình (PII/PIQ)
PII|ảnh ngõ vào quá trình
PIQ|ảnh ngõ ra quá trình
process image partition|phân vùng ảnh quá trình
OB82|tổ chức chẩn đoán I/O Siemens
OB83|tổ chức rút/cắm module Siemens
OB85|tổ chức lỗi chương trình Siemens
OB86|tổ chức lỗi rack Siemens
OB87|tổ chức lỗi truyền thông Siemens
OB121|tổ chức lỗi lập trình Siemens
OB122|tổ chức truy cập vùng cấm Siemens
diagnostic interrupt|ngắt chẩn đoán
hardware interrupt|ngắt phần cứng
time-of-day interrupt|ngắt theo giờ
cyclic interrupt|ngắt cyclic
delay interrupt|ngắt trễ
watchdog interrupt|ngắt watchdog
clock byte|byte xung clock
status word|từ trạng thái
control word|từ điều khiển
PZD|process data (Profibus/Profinet drive)
PKW|parameter data drive
telegram|telegram drive
telegram 1|telegram 1 (tốc độ)
telegram 22|telegram servo
PROFIdrive|profile biến tần Profinet/Profibus
PROFIsafe|profile an toàn Profinet/Profibus
PROFIenergy|profile tiết kiệm năng lượng
CiA 402|profile động cơ CANopen/EtherCAT
DS402|profile CiA 402
operating mode|chế độ vận hành drive
profile position|chế độ vị trí
profile velocity|chế độ tốc độ
profile torque|chế độ moment
homing mode|chế độ về gốc
interpolated position|chế độ nội suy vị trí
cyclic synchronous position|vị trí đồng bộ cyclic
cyclic synchronous velocity|tốc độ đồng bộ cyclic
touch probe|mẫu vị trí / touch probe
probe capture|bắt vị trí theo probe
registration|đăng ký vị trí (print/pack)
print mark|vạch in
web tension|sức căng màng
dancer roll|trục dancer
unwind|tháo cuộn
rewind|quấn cuộn
splicer|nối màng
slitter|máy xả
bagger|máy đóng túi
FFS|máy Form-Fill-Seal
VFFS|máy đóng túi đứng
HFFS|máy đóng túi ngang
flow wrap|máy flowpack
cartoner|máy đóng hộp
case packer|máy đóng thùng
wrapper|máy quấn
stretch wrapper|máy quấn màng PE
shrink tunnel|lò co màng
coder|máy in date
inkjet|máy in phun
TTO|máy in transfer nhiệt
weigh filler|máy chiết cân
auger filler|máy chiết vít
piston filler|máy chiết piston
overflow filler|máy chiết tràn
capping machine|máy siết nắp
capper|máy đóng nắp
filler|máy chiết
mixer|máy trộn
agitator|cánh khuấy
homogenizer|máy đồng hóa
reactor|bồn phản ứng
fermenter|bồn lên men
crystallizer|kết tinh
evaporator|cô đặc
distillation|chưng cất
column|cột
tray|đĩa cột
packing column|cột đệm
reboiler|tái đun
condenser|sinh hàn
reflux|hồi lưu
bottoms|đáy cột
overhead|đỉnh cột
flash drum|bồn flash
knockout drum|bồn tách
separator|bồn tách
coalescer|bộ kết tụ
strainer|lọc thô
y-strainer|lọc Y
basket strainer|lọc rổ
cartridge filter|lọc lõi
bag filter|lọc túi
sand filter|lọc cát
carbon filter|lọc than
UF|siêu lọc
NF|nanofiltration
MF|vi lọc
EDI|điện khử ion
ion exchange|trao đổi ion
mixed bed|cột mixed-bed
degasser|khử khí
chemical dosing|định lượng hóa chất
antiscalant|chống cáu cặn
biocide|diệt khuẩn
corrosion inhibitor|ức chế ăn mòn
pH control|điều khiển pH
ORP control|điều khiển ORP
chlorine residual|clo dư
turbidity control|điều khiển độ đục
sludge|bùn
clarifier|bể lắng
thickener|bể cô đặc
centrifuge|máy ly tâm
filter press|máy ép bùn
belt press|ép băng tải
dryer oven|lò sấy
tunnel dryer|lò sấy hầm
fluid bed dryer|sấy tầng sôi
spray dryer|sấy phun
freeze dryer|đông khô
kiln|lò nung
furnace|lò
burner|đầu đốt
igniter|bugi đánh lửa
flame detector|đầu báo lửa
UV detector|đầu báo UV
IR detector|đầu báo hồng ngoại
pilot flame|lửa mồi
main flame|lửa chính
air-fuel ratio|tỷ lệ gió-nhiên liệu
excess air|không khí dư
O2 trim|chỉnh O2
stack|ống khói
economizer|bộ hâm
superheater|bộ quá nhiệt
desuperheater|giảm quá nhiệt
sootblower|thổi muội
draught|cột gió lò
ID fan|quạt hút
FD fan|quạt thổi
SA fan|quạt gió thứ cấp
feedwater|nước cấp
deaerator|khử khí nước cấp
blowdown tank|bồn xả đáy
steam trap|bẫy hơi
PRV station|trạm giảm áp hơi
header|ống góp
manifold pipe|ống chia
P&ID tag|tag trên P&ID
line number|số đường ống
equipment number|số thiết bị
instrument tag|tag dụng cụ
cable number|số cáp
core number|số lõi
terminal number|số terminal
ferrule number|số cốt
wire marker|ống đánh số dây
heat shrink|ống gen co nhiệt
lacing|buộc dây
duct|máng
trunking|máng nhựa
ladder tray|máng thang
perforated tray|máng đục lỗ
wire mesh tray|máng lưới
underground cable|cáp ngầm
armoured cable|cáp giáp
CY cable|cáp mềm che chắn
YY cable|cáp mềm
SY cable|cáp mềm giáp thép
VFD cable|cáp biến tần
instrument cable|cáp tín hiệu
thermocouple cable|cáp cặp nhiệt
compensation cable|cáp bù
power cable|cáp nguồn
control cable|cáp điều khiển
multicore|đa lõi
twisted shielded pair|cặp xoắn che chắn
STP|cáp xoắn che chắn
UTP|cáp xoắn không che
Cat5e|cáp Cat5e
Cat6|cáp Cat6
fiber patch|dây nhảy quang
pigtail|bím quang
adapter SC|đầu nối quang SC
adapter LC|đầu nối quang LC
OTDR|máy đo phản xạ quang
megohmmeter|đo điện trở cách điện
hipot|thử điện áp cao
loop resistance|điện trở vòng
insulation resistance|điện trở cách điện
continuity|thông mạch
phase rotation|thứ tự pha
earth resistance|điện trở tiếp địa
equipotential bonding|cân bằng thế
lightning protection|chống sét
air terminal|kim thu sét
down conductor|dây dẫn sét
earth pit|hố tiếp địa
Ex d|phòng nổ vỏ chịu áp
Ex e|phòng nổ tăng an toàn
Ex i|an toàn bản chất
Ex n|phòng nổ không đánh lửa
Ex p|phòng nổ thổi áp
Ex t|phòng nổ bụi vỏ
ATEX|chỉ thị ATEX châu Âu
IECEx|chứng nhận IECEx
Zone 0|vùng nổ 0
Zone 1|vùng nổ 1
Zone 2|vùng nổ 2
Zone 20|vùng bụi 20
Zone 21|vùng bụi 21
Zone 22|vùng bụi 22
gas group|nhóm khí
temperature class|cấp nhiệt độ bề mặt
T6|cấp nhiệt T6
IP54|cấp bảo vệ IP54
IP55|cấp bảo vệ IP55
IP66|cấp bảo vệ IP66
IP68|cấp bảo vệ IP68
NEMA 4|vỏ NEMA 4
NEMA 4X|vỏ NEMA 4X (chống ăn mòn)
NEMA 12|vỏ NEMA 12
IK rating|cấp chống va đập IK
IK10|chống va đập IK10
SIL 1|mức SIL 1
SIL 2|mức SIL 2
SIL 3|mức SIL 3
SIL 4|mức SIL 4
PLe|mức hiệu năng e
PLd|mức hiệu năng d
Cat 3|kiến trúc an toàn Category 3
Cat 4|kiến trúc an toàn Category 4
redundant|dư thừa
1oo2|cấu hình 1oo2
2oo3|cấu hình 2oo3
1oo1|cấu hình 1oo1
diversity|đa dạng hóa
common cause|hỏng cùng nguyên nhân
diagnostic coverage|độ phủ chẩn đoán
proof test interval|chu kỳ thử nghiệm định kỳ
demand mode|chế độ theo nhu cầu
continuous mode|chế độ liên tục
low demand|nhu cầu thấp
high demand|nhu cầu cao
spurious trip|trip giả
nuisance trip|trip nhiễu
fail dangerous|hỏng nguy hiểm
fail safe detected|hỏng an toàn phát hiện được
partial stroke|thử van một phần hành trình
PST|partial stroke test
solenoid test|thử van điện từ
bypass key|chìa bypass
maintenance override|ghi đè bảo trì
force list|danh sách force
cross reference|tham chiếu chéo
call structure|cấu trúc gọi
watch table|bảng theo dõi
force table|bảng force
VAT|Variable Table (Siemens)
TIA trace|ghi trace TIA
logic analyzer|phân tích logic
oscilloscope|máy hiện sóng
scope meter|scope cầm tay
signal generator|máy phát tín hiệu
decade resistance|hộp điện trở
RTD simulator|máy giả lập RTD
TC simulator|máy giả lập cặp nhiệt
mA generator|máy phát 4-20 mA
HART modem|modem HART
USB-RS485|bộ chuyển USB-RS485
USB-MPI|cáp USB-MPI Siemens
PC adapter|adapter PC-PLC
ethernet cable|cáp Ethernet
crossover|cáp chéo
patch cord|dây nhảy
RJ45 crimp|bấm RJ45
pinout|sơ đồ chân
A-coded|M12 code A
D-coded|M12 code D (Ethernet)
X-coded|M12 code X
L-coded|M12 code L (cấp nguồn)
T-coded|M12 code T
push-pull|đầu nối đẩy-kéo
Han connector|đầu nối Harting Han
heavy duty connector|đầu nối công nghiệp nặng
rectangular connector|đầu chữ nhật
circular connector|đầu tròn
MIL connector|đầu nối MIL
D-sub 9|đầu DB9
D-sub 15|đầu DB15
D-sub 25|đầu DB25
terminal strip|thanh đấu dây
spring terminal|domino lò xo
screw terminal|domino vít
knife disconnect|domino có cầu dao
fused terminal|domino có cầu chì
ground terminal|domino tiếp địa
end plate|tấm bịt
end bracket|chặn ray
jumpers|cầu đấu
marker strip|thanh ghi số
wiring duct|máng đi dây trong tủ
panel layout|bố trí mặt tủ
GA drawing|bản vẽ tổng thể
SLD|sơ đồ đơn tuyến
schematic diagram|sơ đồ nguyên lý
wiring diagram|sơ đồ đấu dây
interconnection diagram|sơ đồ liên kết
cable schedule|bảng kê cáp
I/O assignment|bảng gán I/O
terminal schedule|bảng terminal
hook-up drawing|bản vẽ lắp đặt instrument
installation detail|chi tiết lắp đặt
typical drawing|bản vẽ điển hình
BOM list|danh mục vật tư
spare list|danh mục phụ tùng
consumable|vật tư tiêu hao
lead time|thời gian giao hàng
MOQ|số lượng đặt tối thiểu
datasheet PDF|file catalog
CAD|thiết kế nhờ máy tính
EPLAN|phần mềm tủ điện EPLAN
AutoCAD Electrical|AutoCAD Electrical
SolidWorks|SolidWorks
see electrical drawing|xem bản vẽ điện
revision cloud|mây sửa bản vẽ
redline|ghi chú đỏ hiện trường
as-built drawing|bản vẽ hoàn công
""".strip().splitlines()
    for line in extra:
        if "|" not in line:
            continue
        en, vi = line.split("|", 1)
        _add(bag, en.strip(), [s.strip() for s in vi.split("/") if s.strip()])


def iter_entries() -> list[Entry]:
    bag: OrderedDict[str, list[str]] = OrderedDict()
    _explicit(bag)
    _isa_tags(bag)
    _expand_instruments(bag)
    _electrical_expand(bag)
    _more_automation(bag)
    _general_vocab(bag)
    return _bag_to_entries(bag, EXAMPLES)


if __name__ == "__main__":
    rows = iter_entries()
    print(f"{len(rows)} EN–VI entries")
