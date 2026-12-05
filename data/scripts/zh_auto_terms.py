#!/usr/bin/env python3
"""Chinese–Vietnamese factory-automation glossary compiled for HanyuDict.

Headwords are standard terms on Chinese HMIs, PLC/VFD manuals and panel drawings.
Vietnamese glosses are original. Build merges them with CVDICT: when the
headword already exists, the industrial sense is placed first and the old
senses are kept.
"""

from __future__ import annotations

import re

# simplified | numbered pinyin | senses separated by ;
TERMS = r"""
# --- HMI buttons and modes ---
启动|qi3 dong4|nút Start; khởi động thiết bị
停止|ting2 zhi3|nút Stop; dừng máy
暂停|zan4 ting2|tạm dừng
继续|ji4 xu4|chạy tiếp
复位|fu4 wei4|reset; xoá lỗi và đưa về trạng thái sẵn sàng
急停|ji2 ting2|dừng khẩn; E-stop
点动|dian3 dong4|chạy nhấp; jog
单步|dan1 bu4|chạy từng bước
单循环|dan1 xun2 huan2|chạy một chu kỳ rồi dừng
连续运行|lian2 xu4 yun4 xing2|chạy liên tục
自动|zi4 dong4|chế độ tự động
手动|shou3 dong4|chế độ bằng tay
半自动|ban4 zi4 dong4|chế độ bán tự động
回原点|hui2 yuan2 dian3|về gốc; homing
回零|hui2 ling2|về không; về gốc
原点|yuan2 dian3|gốc máy; home
清零|qing1 ling2|xoá về không
消音|xiao1 yin1|tắt còi báo
确认|que4 ren4|xác nhận
取消|qu3 xiao1|huỷ
保存|bao3 cun2|lưu
下载|xia4 zai3|nạp xuống PLC
上传|shang4 chuan2|đọc lên từ PLC
登录|deng1 lu4|đăng nhập
注销|zhu4 xiao1|đăng xuất
退出|tui4 chu1|thoát
返回|fan3 hui2|quay lại
首页|shou3 ye4|trang chính
设置|she4 zhi4|cài đặt
帮助|bang1 zhu4|trợ giúp
用户|yong4 hu4|người dùng
权限|quan2 xian4|quyền thao tác
操作员|cao1 zuo4 yuan2|operator
工程师|gong1 cheng2 shi1|kỹ sư
管理员|guan3 li3 yuan2|quản trị
密码|mi4 ma3|mật khẩu
密码错误|mi4 ma3 cuo4 wu4|sai mật khẩu
权限不足|quan2 xian4 bu4 zu2|không đủ quyền
请登录|qing3 deng1 lu4|hãy đăng nhập
请复位|qing3 fu4 wei4|hãy reset
报警|bao4 jing3|báo động
故障|gu4 zhang4|sự cố; fault
警告|jing3 gao4|cảnh báo
危险|wei1 xian3|nguy hiểm
注意|zhu4 yi4|chú ý
禁止|jin4 zhi3|cấm
提示|ti2 shi4|nhắc
运行|yun4 xing2|đang chạy
运行中|yun4 xing2 zhong1|đang chạy
停止中|ting2 zhi3 zhong1|đang dừng
待机|dai4 ji1|chờ; standby
准备就绪|zhun3 bei4 jiu4 xu4|sẵn sàng
故障中|gu4 zhang4 zhong1|đang sự cố
急停中|ji2 ting2 zhong1|đang dừng khẩn
初始化|chu1 shi3 hua4|khởi tạo
试运行|shi4 yun4 xing2|chạy thử
空运行|kong1 yun4 xing2|chạy không tải
空载|kong1 zai4|không tải
带载|dai4 zai4|có tải
负载|fu4 zai4|tải
本地|ben3 di4|tại chỗ
远程|yuan3 cheng2|từ xa
就地|jiu4 di4|tại chỗ; local
维护|wei2 hu4|bảo trì
调试|tiao2 shi4|hiệu chỉnh; debug
仿真|fang3 zhen1|mô phỏng
在线|zai4 xian4|online
离线|li2 xian4|offline
强制|qiang2 zhi4|force; ép trạng thái
取消强制|qu3 xiao1 qiang2 zhi4|bỏ force
屏蔽|ping2 bi4|che; bypass tín hiệu
锁定|suo3 ding4|khoá
解锁|jie3 suo3|mở khoá
使能|shi3 neng2|enable; cho phép
完成|wan2 cheng2|hoàn thành
错误|cuo4 wu4|lỗi
错误代码|cuo4 wu4 dai4 ma3|mã lỗi
当前步|dang1 qian2 bu4|bước hiện tại
步号|bu4 hao4|số bước
配方|pei4 fang1|recipe; công thức
配方号|pei4 fang1 hao4|số recipe
产品型号|chan3 pin3 xing2 hao4|mã sản phẩm
批次号|pi1 ci4 hao4|số lô
序列号|xu4 lie4 hao4|số seri
班次|ban1 ci4|ca làm
白班|bai2 ban1|ca ngày
夜班|ye4 ban1|ca đêm
产量|chan3 liang4|sản lượng
目标产量|mu4 biao1 chan3 liang4|sản lượng mục tiêu
实际产量|shi2 ji4 chan3 liang4|sản lượng thực
不良数|bu4 liang2 shu4|số phế
合格数|he2 ge2 shu4|số đạt
效率|xiao4 lv4|hiệu suất
速度|su4 du4|tốc độ
当前速度|dang1 qian2 su4 du4|tốc độ hiện tại
设定速度|she4 ding4 su4 du4|tốc độ đặt
当前位置|dang1 qian2 wei4 zhi4|vị trí hiện tại
目标位置|mu4 biao1 wei4 zhi4|vị trí đích
设定值|she4 ding4 zhi2|giá trị đặt; setpoint
实际值|shi2 ji4 zhi2|giá trị thực
当前值|dang1 qian2 zhi2|giá trị hiện tại
预设值|yu4 she4 zhi2|giá trị đặt trước
上限|shang4 xian4|giới hạn trên
下限|xia4 xian4|giới hạn dưới
参数|can1 shu4|tham số
补偿|bu3 chang2|bù
补偿值|bu3 chang2 zhi2|giá trị bù
偏差|pian1 cha1|sai lệch
清料|qing1 liao4|xả hết liệu
排料|pai2 liao4|xả liệu
退料|tui4 liao4|trả liệu
补料|bu3 liao4|cấp thêm liệu
换料|huan4 liao4|đổi liệu
换型|huan4 xing2|đổi mã sản phẩm
语言|yu3 yan2|ngôn ngữ
亮度|liang4 du4|độ sáng màn hình
屏保|ping2 bao3|màn hình chờ
触摸屏|chu4 mo1 ping2|màn hình cảm ứng; HMI
人机界面|ren2 ji1 jie4 mian4|giao diện người-máy; HMI
操作面板|cao1 zuo4 mian4 ban3|mặt vận hành
画面|hua4 mian4|màn hình; trang HMI
弹出窗口|tan2 chu1 chuang1 kou3|cửa sổ popup
趋势|qu1 shi4|trend; đồ thị xu hướng
实时曲线|shi2 shi2 qu1 xian4|đường cong thời gian thực
历史报警|li4 shi3 bao4 jing3|lịch sử báo động
实时报警|shi2 shi2 bao4 jing3|báo động hiện tại
报警确认|bao4 jing3 que4 ren4|xác nhận báo động
报警复位|bao4 jing3 fu4 wei4|reset báo động
故障复位|gu4 zhang4 fu4 wei4|reset sự cố

# --- alarms operators actually see ---
设备故障|she4 bei4 gu4 zhang4|thiết bị sự cố
通讯异常|tong1 xun4 yi4 chang2|lỗi truyền thông
通信故障|tong1 xin4 gu4 zhang4|lỗi truyền thông
传感器异常|chuan2 gan3 qi4 yi4 chang2|cảm biến bất thường
气缸未到位|qi4 gang1 wei4 dao4 wei4|xi lanh chưa tới vị trí
安全门打开|an1 quan2 men2 da3 kai1|cửa an toàn đang mở
安全门未关闭|an1 quan2 men2 wei4 guan1 bi4|cửa an toàn chưa đóng
急停被按下|ji2 ting2 bei4 an4 xia4|E-stop đang bị nhấn
正在回原点|zheng4 zai4 hui2 yuan2 dian3|đang về gốc
原点未找到|yuan2 dian3 wei4 zhao3 dao4|không tìm thấy gốc
伺服报警|si4 fu2 bao4 jing3|servo báo động
驱动器故障|qu1 dong4 qi4 gu4 zhang4|drive sự cố
过载跳闸|guo4 zai4 tiao4 zha2|quá tải nhảy aptomat
电机过热|dian4 ji1 guo4 re4|động cơ quá nhiệt
缺料报警|que1 liao4 bao4 jing3|báo hết liệu
满料报警|man3 liao4 bao4 jing3|báo đầy liệu
卡料|ka3 liao4|kẹt liệu
条码错误|tiao2 ma3 cuo4 wu4|sai mã vạch
视觉不合格|shi4 jue2 bu4 he2 ge2|thị giác báo NG
参数超限|can1 shu4 chao1 xian4|tham số vượt giới hạn
通讯超时|tong1 xun4 chao1 shi2|truyền thông quá thời gian
超时|chao1 shi2|quá thời gian
未到位|wei4 dao4 wei4|chưa tới vị trí
到位|dao4 wei4|đã tới vị trí
光栅遮挡|guang1 shan1 zhe1 dang3|rèm quang bị che
请按启动按钮|qing3 an4 qi3 dong4 an4 niu3|hãy nhấn nút khởi động
禁止启动|jin4 zhi3 qi3 dong4|cấm khởi động
允许启动|yun3 xu3 qi3 dong4|cho phép khởi động
启动条件不满足|qi3 dong4 tiao2 jian4 bu4 man3 zu2|chưa đủ điều kiện khởi động

# --- PLC and program ---
可编程逻辑控制器|ke3 bian1 cheng2 luo2 ji5 kong4 zhi4 qi4|bộ điều khiển logic khả trình; PLC
可编程控制器|ke3 bian1 cheng2 kong4 zhi4 qi4|bộ điều khiển khả trình; PLC
控制器|kong4 zhi4 qi4|bộ điều khiển
上位机|shang4 wei4 ji1|máy chủ giám sát; PC phía trên
下位机|xia4 wei4 ji1|bộ điều khiển hiện trường; PLC
梯形图|ti1 xing2 tu2|ladder; sơ đồ thang
语句表|yu3 ju4 biao3|danh sách lệnh; STL
功能块|gong1 neng2 kuai4|khối chức năng
功能块图|gong1 neng2 kuai4 tu2|sơ đồ khối chức năng
结构化文本|jie2 gou4 hua4 wen2 ben3|văn bản có cấu trúc; ST
顺序功能图|shun4 xu4 gong1 neng2 tu2|sơ đồ chức năng tuần tự; SFC
数据块|shu4 ju4 kuai4|khối dữ liệu
组织块|zu3 zhi1 kuai4|khối tổ chức
程序块|cheng2 xu4 kuai4|khối chương trình
子程序|zi3 cheng2 xu4|chương trình con
主程序|zhu3 cheng2 xu4|chương trình chính
中断程序|zhong1 duan4 cheng2 xu4|chương trình ngắt
扫描周期|sao3 miao2 zhou1 qi1|chu kỳ quét
扫描时间|sao3 miao2 shi2 jian1|thời gian quét
看门狗|kan4 men2 gou3|watchdog
掉电保持|diao4 dian4 bao3 chi2|nhớ khi mất điện
冷启动|leng3 qi3 dong4|khởi động lạnh
热启动|re4 qi3 dong4|khởi động nóng
暖启动|nuan3 qi3 dong4|khởi động ấm
首次扫描|shou3 ci4 sao3 miao2|vòng quét đầu
上升沿|shang4 sheng1 yan2|sườn lên
下降沿|xia4 jiang4 yan2|sườn xuống
置位|zhi4 wei4|set
自锁|zi4 suo3|tự giữ
互锁|hu4 suo3|khoá chéo
联锁|lian2 suo3|liên động
延时接通|yan2 shi2 jie1 tong1|trễ đóng; on-delay
延时断开|yan2 shi2 duan4 kai1|trễ mở; off-delay
接通延时|jie1 tong1 yan2 shi2|trễ khi đóng
断开延时|duan4 kai1 yan2 shi2|trễ khi ngắt
定时器|ding4 shi2 qi4|timer
计数器|ji4 shu4 qi4|counter
加计数|jia1 ji4 shu4|đếm lên
减计数|jian3 ji4 shu4|đếm xuống
比较|bi3 jiao4|so sánh
传送|chuan2 song4|truyền; move
移位|yi2 wei4|dịch bit
数据类型|shu4 ju4 lei4 xing2|kiểu dữ liệu
布尔|bu4 er3|boolean
整型|zheng3 xing2|số nguyên
浮点|fu2 dian3|số thực
双字|shuang1 zi4|double word
字符串|zi4 fu2 chuan4|chuỗi ký tự
数组|shu4 zu3|mảng
结构体|jie2 gou4 ti3|struct
指针|zhi3 zhen1|con trỏ
保持型|bao3 chi2 xing2|giữ giá trị khi mất điện
非保持型|fei1 bao3 chi2 xing2|không giữ khi mất điện
初始值|chu1 shi3 zhi2|giá trị ban đầu
符号地址|fu2 hao4 di4 zhi3|địa chỉ ký hiệu
绝对地址|jue2 dui4 di4 zhi3|địa chỉ tuyệt đối
交叉引用|jiao1 cha1 yin3 yong4|tham chiếu chéo
变量|bian4 liang4|biến
标签|biao1 qian1|tag
地址|di4 zhi3|địa chỉ
调用|diao4 yong4|gọi
诊断|zhen3 duan4|chẩn đoán
诊断缓冲|zhen3 duan4 huan3 chong1|bộ đệm chẩn đoán
固件|gu4 jian4|firmware
固件版本|gu4 jian4 ban3 ben3|phiên bản firmware
模块|mo2 kuai4|module
电源模块|dian4 yuan2 mo2 kuai4|module nguồn
数字量模块|shu4 zi4 liang4 mo2 kuai4|module số
模拟量模块|mo2 ni3 liang4 mo2 kuai4|module tương tự
通讯模块|tong1 xun4 mo2 kuai4|module truyền thông
扩展模块|kuo4 zhan3 mo2 kuai4|module mở rộng
远程模块|yuan3 cheng2 mo2 kuai4|module từ xa
分布式|fen1 bu4 shi4|phân tán
耦合器|ou3 he2 qi4|coupler
背板|bei4 ban3|backplane
导轨|dao3 gui3|ray lắp
编程电缆|bian1 cheng2 dian4 lan3|cáp lập trình
立即输入|li4 ji2 shu1 ru4|đọc ngõ vào ngay
立即输出|li4 ji2 shu1 chu1|ghi ngõ ra ngay
数字量|shu4 zi4 liang4|tín hiệu số
模拟量|mo2 ni3 liang4|tín hiệu tương tự
开关量|kai1 guan1 liang4|tín hiệu đóng cắt
输入|shu1 ru4|ngõ vào
输出|shu1 chu1|ngõ ra
数字量输入|shu4 zi4 liang4 shu1 ru4|ngõ vào số
数字量输出|shu4 zi4 liang4 shu1 chu1|ngõ ra số
模拟量输入|mo2 ni3 liang4 shu1 ru4|ngõ vào tương tự
模拟量输出|mo2 ni3 liang4 shu1 chu1|ngõ ra tương tự
寄存器|ji4 cun2 qi4|thanh ghi
线圈|xian4 quan1|coil
保持寄存器|bao3 chi2 ji4 cun2 qi4|holding register
输入寄存器|shu1 ru4 ji4 cun2 qi4|input register
离散输入|li2 san4 shu1 ru4|ngõ vào rời rạc
站号|zhan4 hao4|số trạm
从站|cong2 zhan4|trạm tớ
主站|zhu3 zhan4|trạm chủ
波特率|bo1 te4 lv4|tốc độ baud
数据位|shu4 ju4 wei4|bit dữ liệu
停止位|ting2 zhi3 wei4|bit dừng
校验位|jiao4 yan4 wei4|bit chẵn lẻ
奇校验|ji1 jiao4 yan4|parity lẻ
偶校验|ou3 jiao4 yan4|parity chẵn
无校验|wu2 jiao4 yan4|không parity
轮询|lun2 xun2|quét tuần tự; polling
重试|chong2 shi4|thử lại
心跳|xin1 tiao4|tín hiệu sống
断线|duan4 xian4|đứt dây
断线检测|duan4 xian4 jian3 ce4|phát hiện đứt dây
短路检测|duan3 lu4 jian3 ce4|phát hiện ngắn mạch
从站掉线|cong2 zhan4 diao4 xian4|trạm tớ mất kết nối
冗余|rong2 yu2|dư thừa; redundant
冗余切换|rong2 yu2 qie1 huan4|chuyển sang kênh dự phòng
双通道|shuang1 tong1 dao4|hai kênh

# --- drives, servo, motion ---
变频器|bian4 pin2 qi4|biến tần
变频|bian4 pin2|biến đổi tần số
软启动器|ruan3 qi3 dong4 qi4|khởi động mềm
伺服|si4 fu2|truyền động servo
伺服电机|si4 fu2 dian4 ji1|động cơ servo
伺服驱动器|si4 fu2 qu1 dong4 qi4|servo drive
步进电机|bu4 jin4 dian4 ji1|động cơ bước
步进驱动器|bu4 jin4 qu1 dong4 qi4|driver động cơ bước
脉冲|mai4 chong1|xung
脉冲输出|mai4 chong1 shu1 chu1|ngõ ra xung
脉冲输入|mai4 chong1 shu1 ru4|ngõ vào xung
方向信号|fang1 xiang4 xin4 hao4|tín hiệu hướng
脉冲当量|mai4 chong1 dang1 liang4|độ dịch trên một xung
电子齿轮|dian4 zi3 chi3 lun2|bánh răng điện tử
电子凸轮|dian4 zi3 tu2 lun2|cam điện tử
编码器|bian1 ma3 qi4|encoder
旋转编码器|xuan2 zhuan3 bian1 ma3 qi4|encoder quay
绝对值编码器|jue2 dui4 zhi2 bian1 ma3 qi4|encoder tuyệt đối
增量编码器|zeng1 liang4 bian1 ma3 qi4|encoder tăng
分辨率|fen1 bian4 lv4|độ phân giải
原点开关|yuan2 dian3 kai1 guan1|công tắc gốc
正限位|zheng4 xian4 wei4|công tắc giới hạn dương
负限位|fu4 xian4 wei4|công tắc giới hạn âm
软限位|ruan3 xian4 wei4|giới hạn mềm
硬限位|ying4 xian4 wei4|giới hạn cứng
限位|xian4 wei4|giới hạn hành trình
跟随误差|gen1 sui2 wu4 cha1|sai lệch bám
位置环|wei4 zhi4 huan2|vòng vị trí
速度环|su4 du4 huan2|vòng tốc độ
电流环|dian4 liu2 huan2|vòng dòng
增益|zeng1 yi4|độ lợi; gain
刚性|gang1 xing4|độ cứng servo
惯量比|guan4 liang4 bi3|tỷ số quán tính
自整定|zi4 zheng3 ding4|tự chỉnh
共振|gong4 zhen4|cộng hưởng
陷波滤波器|xian4 bo1 lv4 bo1 qi4|lọc triệt cộng hưởng
插补|cha1 bu3|nội suy
直线插补|zhi2 xian4 cha1 bu3|nội suy thẳng
圆弧插补|yuan2 hu2 cha1 bu3|nội suy cung
坐标系|zuo4 biao1 xi4|hệ toạ độ
示教|shi4 jiao1|dạy vị trí
轨迹|gui3 ji4|quỹ đạo
关节|guan1 jie2|khớp robot
末端执行器|mo4 duan1 zhi2 xing2 qi4|bộ chấp hành đầu robot
加速度|jia1 su4 du4|gia tốc
减速度|jian3 su4 du4|giảm tốc
加速时间|jia1 su4 shi2 jian1|thời gian tăng tốc
减速时间|jian3 su4 shi2 jian1|thời gian giảm tốc
正转|zheng4 zhuan4|quay thuận
反转|fan3 zhuan4|quay ngược
转速|zhuan4 su4|tốc độ quay
转矩|zhuan4 ju3|mô-men
扭矩|niu3 ju3|mô-men siết
扭力|niu3 li4|lực siết
抱闸|bao4 zha2|phanh từ động cơ
制动器|zhi4 dong4 qi4|phanh
制动电阻|zhi4 dong4 dian4 zu3|điện trở hãm
制动单元|zhi4 dong4 dan1 yuan2|bộ hãm
再生电阻|zai4 sheng1 dian4 zu3|điện trở tái sinh
能耗制动|neng2 hao4 zhi4 dong4|hãm tiêu tán
再生制动|zai4 sheng1 zhi4 dong4|hãm tái sinh
直流制动|zhi2 liu2 zhi4 dong4|hãm một chiều
自由停车|zi4 you2 ting2 che1|dừng trớn
减速停车|jian3 su4 ting2 che1|dừng theo dốc giảm tốc
频率给定|pin2 lv4 gei3 ding4|tần số đặt
给定|gei3 ding4|giá trị chủ đạo; reference
运行频率|yun4 xing2 pin2 lv4|tần số đang chạy
输出频率|shu1 chu1 pin2 lv4|tần số ngõ ra
输出电流|shu1 chu1 dian4 liu2|dòng ngõ ra
输出电压|shu1 chu1 dian4 ya1|điện áp ngõ ra
直流母线|zhi2 liu2 mu3 xian4|thanh cái DC
母线电压|mu3 xian4 dian4 ya1|điện áp thanh cái
载波频率|zai3 bo1 pin2 lv4|tần số sóng mang
矢量控制|shi3 liang4 kong4 zhi4|điều khiển vector
转矩控制|zhuan4 ju3 kong4 zhi4|điều khiển mô-men
多段速|duo1 duan4 su4|nhiều cấp tốc độ
点动频率|dian3 dong4 pin2 lv4|tần số jog
跳跃频率|tiao4 yue4 pin2 lv4|tần số bỏ qua
转矩提升|zhuan4 ju3 ti2 sheng1|bù mô-men vùng tốc độ thấp
转差补偿|zhuan3 cha1 bu3 chang2|bù trượt
滑差|hua2 cha1|độ trượt
电机自学习|dian4 ji1 zi4 xue2 xi2|tự học thông số động cơ
参数辨识|can1 shu4 bian4 shi2|nhận dạng tham số
静止自学习|jing4 zhi3 zi4 xue2 xi2|tự học khi đứng yên
旋转自学习|xuan2 zhuan3 zi4 xue2 xi2|tự học khi quay
过流|guo4 liu2|quá dòng
过压|guo4 ya1|quá áp
欠压|qian4 ya1|thiếu áp
过载|guo4 zai4|quá tải
过热|guo4 re4|quá nhiệt
过速|guo4 su4|quá tốc
缺相|que1 xiang4|mất pha
堵转|du3 zhuan4|kẹt trục; stall
飞车|fei1 che1|quay vọt không kiểm soát
失步|shi1 bu4|mất bước
超程|chao1 cheng2|vượt hành trình
超调|chao1 tiao2|vọt lố
稳态误差|wen4 tai4 wu4 cha1|sai lệch xác lập
编码器断线|bian1 ma3 qi4 duan4 xian4|đứt dây encoder
编码器电池|bian1 ma3 qi4 dian4 chi2|pin encoder
绝对值丢失|jue2 dui4 zhi2 diu1 shi1|mất giá trị tuyệt đối
驱动器过热|qu1 dong4 qi4 guo4 re4|drive quá nhiệt
外部故障|wai4 bu4 gu4 zhang4|lỗi ngoài
参数锁定|can1 shu4 suo3 ding4|khoá tham số
命令源|ming4 ling4 yuan2|nguồn lệnh chạy
频率源|pin2 lv4 yuan2|nguồn tần số đặt
两线制|liang3 xian4 zhi4|điều khiển hai dây
三线制|san1 xian4 zhi4|điều khiển ba dây
模拟输入|mo2 ni3 shu1 ru4|ngõ vào tương tự
模拟输出|mo2 ni3 shu1 chu1|ngõ ra tương tự
键盘|jian4 pan2|bàn phím biến tần
运行命令|yun4 xing2 ming4 ling4|lệnh chạy
故障代码|gu4 zhang4 dai4 ma3|mã sự cố
电抗器|dian4 kang4 qi4|cuộn kháng
进线电抗器|jin4 xian4 dian4 kang4 qi4|cuộn kháng đầu vào
输出电抗器|shu1 chu1 dian4 kang4 qi4|cuộn kháng đầu ra
滤波器|lv4 bo1 qi4|bộ lọc
减速机|jian3 su4 ji1|hộp giảm tốc
行星减速机|xing2 xing1 jian3 su4 ji1|hộp giảm tốc hành tinh
蜗轮蜗杆|wo1 lun2 wo1 gan3|trục vít bánh vít
谐波减速机|xie2 bo1 jian3 su4 ji1|hộp giảm tốc sóng
联轴器|lian2 zhou2 qi4|khớp nối trục
梅花联轴器|mei2 hua1 lian2 zhou2 qi4|khớp nối hoa mai
膜片联轴器|mo2 pian4 lian2 zhou2 qi4|khớp nối màng
同步带|tong2 bu4 dai4|đai đồng bộ
齿轮齿条|chi3 lun2 chi3 tiao2|bánh răng thanh răng
滚珠丝杠|gun3 zhu1 si1 gang4|vít me bi
直线导轨|zhi2 xian4 dao3 gui3|ray trượt thẳng
滑块|hua2 kuai4|con trượt
轴承|zhou2 cheng2|vòng bi
凸轮分割器|tu2 lun2 fen1 ge1 qi4|bộ chia cam
分度盘|fen1 du4 pan2|mâm chia độ

# --- sensors and discrete devices ---
传感器|chuan2 gan3 qi4|cảm biến trên máy
接近开关|jie1 jin4 kai1 guan1|cảm biến tiệm cận
电感式接近开关|dian4 gan3 shi4 jie1 jin4 kai1 guan1|tiệm cận điện cảm
电容式接近开关|dian4 rong2 shi4 jie1 jin4 kai1 guan1|tiệm cận điện dung
光电开关|guang1 dian4 kai1 guan1|công tắc quang
光电传感器|guang1 dian4 chuan2 gan3 qi4|cảm biến quang
漫反射|man4 fan3 she4|phản xạ khuếch tán
对射|dui4 she4|thu-phát đối nhau
回归反射|hui2 gui1 fan3 she4|phản xạ gương
反射板|fan3 she4 ban3|tấm gương phản xạ
光纤传感器|guang1 xian1 chuan2 gan3 qi4|cảm biến sợi quang
光纤放大器|guang1 xian1 fang1 da4 qi4|bộ khuếch đại sợi quang
色标传感器|se4 biao1 chuan2 gan3 qi4|cảm biến vạch màu
激光传感器|ji1 guang1 chuan2 gan3 qi4|cảm biến laser
超声波传感器|chao1 sheng1 bo1 chuan2 gan3 qi4|cảm biến siêu âm
位移传感器|wei4 yi2 chuan2 gan3 qi4|cảm biến dịch chuyển
光栅尺|guang1 shan1 chi3|thước quang
磁栅|ci2 shan1|thước từ
行程开关|xing2 cheng2 kai1 guan1|công tắc hành trình
限位开关|xian4 wei4 kai1 guan1|công tắc giới hạn
微动开关|wei1 dong4 kai1 guan1|công tắc micro
磁性开关|ci2 xing4 kai1 guan1|công tắc từ xi lanh
门开关|men2 kai1 guan1|công tắc cửa
脚踏开关|jiao3 ta4 kai1 guan1|bàn đạp chân
检测距离|jian3 ce4 ju4 li2|khoảng cách phát hiện
响应时间|xiang3 ying4 shi2 jian1|thời gian đáp ứng
常开|chang2 kai1|thường mở; NO
常闭|chang2 bi4|thường đóng; NC
常开触点|chang2 kai1 chu4 dian3|tiếp điểm thường mở
常闭触点|chang2 bi4 chu4 dian3|tiếp điểm thường đóng
干接点|gan1 jie1 dian3|tiếp điểm khô
湿接点|shi1 jie1 dian3|tiếp điểm ướt
无源触点|wu2 yuan2 chu4 dian3|tiếp điểm không nguồn
有源触点|you3 yuan2 chu4 dian3|tiếp điểm có nguồn
漏型|lou4 xing2|ngõ ra NPN; sink
源型|yuan2 xing2|ngõ ra PNP; source
差分信号|cha1 fen1 xin4 hao4|tín hiệu vi sai
集电极开路|ji2 dian4 ji2 kai1 lu4|ngõ ra collector hở
推挽输出|tui1 wan3 shu1 chu1|ngõ ra đẩy kéo
按钮|an4 niu3|nút nhấn
急停按钮|ji2 ting2 an4 niu3|nút dừng khẩn
启动按钮|qi3 dong4 an4 niu3|nút khởi động
停止按钮|ting2 zhi3 an4 niu3|nút dừng
复位按钮|fu4 wei4 an4 niu3|nút reset
带灯按钮|dai4 deng1 an4 niu3|nút có đèn
蘑菇头|mo2 gu1 tou2|nút nấm
选择开关|xuan3 ze2 kai1 guan1|công tắc chọn
钥匙开关|yao4 shi5 kai1 guan1|công tắc chìa khoá
指示灯|zhi3 shi4 deng1|đèn báo
三色灯|san1 se4 deng1|đèn tháp ba màu
蜂鸣器|feng1 ming2 qi4|còi
继电器|ji4 dian4 qi4|rơle
中间继电器|zhong1 jian1 ji4 dian4 qi4|rơle trung gian
时间继电器|shi2 jian1 ji4 dian4 qi4|rơle thời gian
固态继电器|gu4 tai4 ji4 dian4 qi4|rơle bán dẫn
安全继电器|an1 quan2 ji4 dian4 qi4|rơle an toàn
接触器|jie1 chu4 qi4|contactor
交流接触器|jiao1 liu2 jie1 chu4 qi4|contactor xoay chiều
热继电器|re4 ji4 dian4 qi4|rơle nhiệt
辅助触点|fu3 zhu4 chu4 dian3|tiếp điểm phụ
主触点|zhu3 chu4 dian3|tiếp điểm chính
线圈电压|xian4 quan1 dian4 ya1|điện áp cuộn hút
吸合|xi1 he2|hút đóng
释放|shi4 fang4|nhả
断路器|duan4 lu4 qi4|aptomat
微型断路器|wei1 xing2 duan4 lu4 qi4|aptomat tép
塑壳断路器|su4 ke2 duan4 lu4 qi4|aptomat vỏ đúc
框架断路器|kuang4 jia4 duan4 lu4 qi4|aptomat khung
漏电断路器|lou4 dian4 duan4 lu4 qi4|aptomat chống rò
隔离开关|ge2 li2 kai1 guan1|cầu dao cách ly
负荷开关|fu4 he4 kai1 guan1|cầu dao có tải
转换开关|zhuan3 huan4 kai1 guan1|công tắc chuyển
熔断器|rong2 duan4 qi4|cầu chì
熔芯|rong2 xin1|dây chảy
浪涌保护器|lang4 yong3 bao3 hu4 qi4|chống sét lan truyền
避雷器|bi4 lei2 qi4|chống sét
开关电源|kai1 guan1 dian4 yuan2|nguồn xung
直流电源|zhi2 liu2 dian4 yuan2|nguồn một chiều
隔离变压器|ge2 li2 bian4 ya1 qi4|biến áp cách ly
蓄电池|xu4 dian4 chi2|ắc quy
冗余电源|rong2 yu2 dian4 yuan2|nguồn dư thừa
不间断电源|bu4 jian4 duan4 dian4 yuan2|bộ lưu điện; UPS

# --- pneumatic and hydraulic ---
气缸|qi4 gang1|xi lanh khí nén
无杆气缸|wu2 gan3 qi4 gang1|xi lanh không cần
双作用气缸|shuang1 zuo4 yong4 qi4 gang1|xi lanh tác dụng kép
单作用气缸|dan1 zuo4 yong4 qi4 gang1|xi lanh tác dụng đơn
旋转气缸|xuan2 zhuan3 qi4 gang1|xi lanh quay
阻挡气缸|zu3 dang3 qi4 gang1|xi lanh chặn phôi
磁性开关|ci2 xing4 kai1 guan1|công tắc từ của xi lanh
活塞|huo2 sai1|pít-tông
活塞杆|huo2 sai1 gan3|ty xi lanh
缸径|gang1 jing4|đường kính xi lanh
行程|xing2 cheng2|hành trình xi lanh hoặc trục
出力|chu1 li4|lực đẩy
缓冲|huan3 chong1|giảm chấn cuối hành trình
电磁阀|dian4 ci2 fa2|van điện từ
电磁换向阀|dian4 ci2 huan4 xiang4 fa2|van đảo chiều điện từ
单向阀|dan1 xiang4 fa2|van một chiều
节流阀|jie2 liu2 fa2|van tiết lưu
速度控制阀|su4 du4 kong4 zhi4 fa2|van chỉnh tốc xi lanh
减压阀|jian3 ya1 fa2|van giảm áp
溢流阀|yi4 liu2 fa2|van tràn
比例阀|bi3 li4 fa2|van tỷ lệ
伺服阀|si4 fu2 fa2|van servo
气控阀|qi4 kong4 fa2|van điều khiển bằng khí
手控阀|shou3 kong4 fa2|van gạt tay
二位五通|er4 wei4 wu3 tong1|van 5 cửa 2 vị trí
三位五通|san1 wei4 wu3 tong1|van 5 cửa 3 vị trí
二位三通|er4 wei4 san1 tong1|van 3 cửa 2 vị trí
先导式|xian1 dao3 shi4|kiểu pilot
直动式|zhi2 dong4 shi4|kiểu tác động trực tiếp
气源三联件|qi4 yuan2 san1 lian2 jian4|bộ lọc-chỉnh áp-bôi trơn
过滤器|guo4 lv4 qi4|bộ lọc
油雾器|you2 wu4 qi4|bộ phun dầu
调压阀|tiao2 ya1 fa2|van chỉnh áp
气管|qi4 guan3|ống khí
接头|jie1 tou2|đầu nối
快插接头|kuai4 cha1 jie1 tou2|đầu cắm nhanh
螺纹接头|luo2 wen2 jie1 tou2|đầu ren
消音器|xiao1 yin1 qi4|bộ giảm thanh khí xả
消声器|xiao1 sheng1 qi4|bộ giảm thanh
储气罐|chu3 qi4 guan4|bình chứa khí
干燥机|gan1 zao4 ji1|máy sấy khí
冷冻式干燥机|leng3 dong4 shi4 gan1 zao4 ji1|máy sấy khí lạnh
吸附式干燥机|xi1 fu4 shi4 gan1 zao4 ji1|máy sấy khí hấp phụ
油水分离器|you2 shui3 fen1 li2 qi4|bộ tách dầu nước
自动排水器|zi4 dong4 pai2 shui3 qi4|xả nước tự động
真空吸盘|zhen1 kong1 xi1 pan2|giác hút chân không
吸盘|xi1 pan2|giác hút
真空发生器|zhen1 kong1 fa1 sheng1 qi4|bầu tạo chân không
真空破坏|zhen1 kong1 po4 huai4|phá chân không
气源|qi4 yuan2|nguồn khí
气压|qi4 ya1|áp suất khí
液压|ye4 ya1|thuỷ lực
液压站|ye4 ya1 zhan4|trạm thuỷ lực
液压泵|ye4 ya1 beng4|bơm thuỷ lực
液压缸|ye4 ya1 gang1|xi lanh thuỷ lực
油箱|you2 xiang1|thùng dầu
滤油器|lv4 you2 qi4|lọc dầu
蓄能器|xu4 neng2 qi4|bình tích áp
油位|you2 wei4|mức dầu

# --- process instruments ---
变送器|bian4 song4 qi4|bộ chuyển đổi đo; transmitter
压力变送器|ya1 li4 bian4 song4 qi4|transmitter áp suất
差压变送器|cha1 ya1 bian4 song4 qi4|transmitter chênh áp
温度变送器|wen1 du4 bian4 song4 qi4|transmitter nhiệt độ
液位变送器|ye4 wei4 bian4 song4 qi4|transmitter mức
流量变送器|liu2 liang4 bian4 song4 qi4|transmitter lưu lượng
压力表|ya1 li4 biao3|đồng hồ áp
压力传感器|ya1 li4 chuan2 gan3 qi4|cảm biến áp suất
压力开关|ya1 li4 kai1 guan1|công tắc áp suất
温度传感器|wen1 du4 chuan2 gan3 qi4|cảm biến nhiệt độ
温度开关|wen1 du4 kai1 guan1|công tắc nhiệt độ
热电偶|re4 dian4 ou3|cặp nhiệt
热电阻|re4 dian4 zu3|điện trở nhiệt; RTD
铠装热电偶|kai3 zhuang1 re4 dian4 ou3|cặp nhiệt bọc thép
补偿导线|bu3 chang2 dao3 xian4|dây bù cặp nhiệt
冷端补偿|leng3 duan1 bu3 chang2|bù đầu lạnh
分度号|fen1 du4 hao4|mã loại cảm biến nhiệt
流量计|liu2 liang4 ji4|lưu lượng kế
电磁流量计|dian4 ci2 liu2 liang4 ji4|lưu lượng kế điện từ
质量流量计|zhi4 liang4 liu2 liang4 ji4|lưu lượng kế khối lượng
涡街流量计|wo1 jie1 liu2 liang4 ji4|lưu lượng kế vortex
超声波流量计|chao1 sheng1 bo1 liu2 liang4 ji4|lưu lượng kế siêu âm
转子流量计|zhuan4 zi3 liu2 liang4 ji4|lưu lượng kế phao
孔板|kong3 ban3|tấm lỗ đo lưu lượng
液位计|ye4 wei4 ji4|đồng hồ mức
雷达液位计|lei2 da2 ye4 wei4 ji4|đo mức radar
磁翻板液位计|ci2 fan1 ban3 ye4 wei4 ji4|đo mức từ tính
浮球液位计|fu2 qiu2 ye4 wei4 ji4|phao đo mức
料位|liao4 wei4|mức liệu
液位|ye4 wei4|mức chất lỏng
料位计|liao4 wei4 ji4|cảm biến mức liệu
流量开关|liu2 liang4 kai1 guan1|công tắc dòng
液位开关|ye4 wei4 kai1 guan1|công tắc mức
调节阀|tiao2 jie2 fa2|van điều khiển
切断阀|qie1 duan4 fa2|van đóng ngắt
球阀|qiu2 fa2|van bi
蝶阀|die2 fa2|van bướm
闸阀|zha2 fa2|van cửa
截止阀|jie2 zhi3 fa2|van cầu
止回阀|zhi3 hui2 fa2|van một chiều
安全阀|an1 quan2 fa2|van an toàn
三通调节阀|san1 tong1 tiao2 jie2 fa2|van điều khiển ba ngả
自力式调节阀|zi4 li4 shi4 tiao2 jie2 fa2|van điều khiển tự vận hành
阀门定位器|fa2 men2 ding4 wei4 qi4|bộ định vị van
电气转换器|dian4 qi4 zhuan3 huan4 qi4|bộ chuyển dòng-khí
气开|qi4 kai1|mất khí thì đóng; air-to-open
气关|qi4 guan1|mất khí thì mở; air-to-close
故障开|gu4 zhang4 kai1|sự cố thì mở
故障关|gu4 zhang4 guan1|sự cố thì đóng
阀芯|fa2 xin1|ty van
阀座|fa2 zuo4|đế van
手轮|shou3 lun2|tay quay
旁路|pang2 lu4|đường vòng
旁路阀|pang2 lu4 fa2|van đường vòng
执行器|zhi2 xing2 qi4|bộ chấp hành
执行机构|zhi2 xing2 ji1 gou4|cơ cấu chấp hành
气动执行器|qi4 dong4 zhi2 xing2 qi4|bộ chấp hành khí nén
电动执行器|dian4 dong4 zhi2 xing2 qi4|bộ chấp hành điện
安全栅|an1 quan2 zha4|rào an toàn bản chất; barrier
隔离器|ge2 li2 qi4|bộ cách ly tín hiệu
配电器|pei4 dian4 qi4|bộ cấp nguồn loop
接线箱|jie1 xian4 xiang1|hộp đấu dây hiện trường
就地指示|jiu4 di4 zhi3 shi4|chỉ thị tại chỗ
远传|yuan3 chuan2|truyền xa
量程|liang4 cheng2|dải đo
量程上限|liang4 cheng2 shang4 xian4|cận trên dải đo
量程下限|liang4 cheng2 xia4 xian4|cận dưới dải đo
工程单位|gong1 cheng2 dan1 wei4|đơn vị kỹ thuật
工程值|gong1 cheng2 zhi2|giá trị đã quy đổi
原始值|yuan2 shi3 zhi2|giá trị thô
精度|jing4 du4|độ chính xác
重复性|chong2 fu4 xing4|độ lặp
线性度|xian4 xing4 du4|độ tuyến tính
死区|si3 qu1|vùng chết
零点|ling2 dian3|điểm không
零点校准|ling2 dian3 jiao4 zhun3|hiệu chuẩn điểm không
量程校准|liang4 cheng2 jiao4 zhun3|hiệu chuẩn dải đo
校准|jiao4 zhun3|hiệu chuẩn
校验|jiao4 yan4|kiểm chuẩn
检定|jian3 ding4|kiểm định
回路|hui2 lu4|vòng đo
回路图|hui2 lu4 tu2|sơ đồ vòng đo
仪表|yi2 biao3|dụng cụ đo
管道及仪表流程图|guan3 dao4 ji2 yi2 biao3 liu2 cheng2 tu2|sơ đồ đường ống và dụng cụ đo
工艺流程图|gong1 yi4 liu2 cheng2 tu2|sơ đồ công nghệ

# --- control loops ---
闭环|bi4 huan2|vòng kín
开环|kai1 huan2|vòng hở
反馈|fan3 kui4|phản hồi
前馈|qian2 kui4|bù nhiễu trước
串级|chuan4 ji2|điều khiển tầng
比例|bi3 li4|khâu tỷ lệ
积分|ji1 fen1|khâu tích phân
微分|wei1 fen1|khâu vi phân
比例增益|bi3 li4 zeng1 yi4|độ lợi tỷ lệ
积分时间|ji1 fen1 shi2 jian1|thời gian tích phân
微分时间|wei1 fen1 shi2 jian1|thời gian vi phân
采样周期|cai3 yang4 zhou1 qi1|chu kỳ lấy mẫu
滤波|lv4 bo1|lọc
滤波时间|lv4 bo1 shi2 jian1|thời gian lọc
过程值|guo4 cheng2 zhi2|giá trị quá trình
过程控制|guo4 cheng2 kong4 zhi4|điều khiển quá trình
运动控制|yun4 dong4 kong4 zhi4|điều khiển chuyển động
顺序控制|shun4 xu4 kong4 zhi4|điều khiển tuần tự
逻辑控制|luo2 ji5 kong4 zhi4|điều khiển logic
温度控制|wen1 du4 kong4 zhi4|điều khiển nhiệt độ
压力控制|ya1 li4 kong4 zhi4|điều khiển áp suất
流量控制|liu2 liang4 kong4 zhi4|điều khiển lưu lượng
液位控制|ye4 wei4 kong4 zhi4|điều khiển mức
张力控制|zhang1 li4 kong4 zhi4|điều khiển sức căng
同步控制|tong2 bu4 kong4 zhi4|điều khiển đồng bộ
定位|ding4 wei4|định vị
张力|zhang1 li4|sức căng
纠偏|jiu1 pian1|chỉnh lệch biên
对中|dui4 zhong1|đưa về tâm
收卷|shou1 juan3|cuốn
放卷|fang4 juan3|nhả cuộn
追剪|zhui1 jian3|cắt đuổi theo web
飞剪|fei1 jian3|cắt bay
临界比例度|lin2 jie4 bi3 li4 du4|độ lợi tới hạn
调节时间|tiao2 jie2 shi2 jian1|thời gian xác lập
上升时间|shang4 sheng1 shi2 jian1|thời gian tăng
衰减|shuai1 jian3|suy giảm
振荡|zhen4 dang4|dao động
过冲|guo4 chong1|vọt lố

# --- robot, vision, assembly ---
机器人|ji1 qi4 ren2|robot
机械手|ji1 xie4 shou3|tay máy
夹爪|jia1 zhua3|bàn kẹp
焊枪|han4 qiang1|mỏ hàn
点焊|dian3 han4|hàn điểm
弧焊|hu2 han4|hàn hồ quang
涂胶|tu2 jiao1|bôi keo
点胶|dian3 jiao1|nhả keo
拧紧|ning2 jin3|siết vít
螺丝机|luo2 si1 ji1|máy bắn vít
滑牙|hua2 ya2|trượt ren
浮高|fu2 gao1|vít nổi
漏打|lou4 da3|sót vít
反松|fan3 song1|bị nới ngược
视觉|shi4 jue2|thị giác máy
视觉检测|shi4 jue2 jian3 ce4|kiểm tra bằng camera
工业相机|gong1 ye4 xiang4 ji1|camera công nghiệp
镜头|jing4 tou2|ống kính
光源|guang1 yuan2|đèn chiếu
曝光|bao4 guang1|phơi sáng
像素|xiang4 su4|điểm ảnh
视野|shi4 ye3|vùng nhìn
标定|biao1 ding4|hiệu chuẩn toạ độ
手眼标定|shou3 yan3 biao1 ding4|hiệu chuẩn tay-mắt
模板匹配|mo2 ban3 pi3 pei4|khớp mẫu
字符识别|zi4 fu2 shi2 bie2|nhận dạng ký tự
条码识别|tiao2 ma3 shi2 bie2|đọc mã vạch
缺陷检测|que1 xian4 jian3 ce4|dò khuyết tật
尺寸测量|chi3 cun4 ce4 liang2|đo kích thước
缺陷|que1 xian4|khuyết tật
良品|liang2 pin3|hàng đạt
不良品|bu4 liang2 pin3|hàng không đạt
合格|he2 ge2|đạt
不合格|bu4 he2 ge2|không đạt
超差|chao1 cha1|vượt dung sai
公差|gong1 cha1|dung sai
返工|fan3 gong1|làm lại
报废|bao4 fei4|phế phẩm
隔离|ge2 li2|cách ly
放行|fang4 xing2|cho đi tiếp
让步接收|rang4 bu4 jie1 shou1|nhận nhượng bộ
追溯|zhui1 su4|truy xuất nguồn gốc
首件|shou3 jian4|sản phẩm đầu
末件|mo4 jian4|sản phẩm cuối
抽检|chou1 jian3|kiểm mẫu
全检|quan2 jian3|kiểm 100%
免检|mian3 jian3|miễn kiểm
扫码|sao3 ma3|quét mã
扫码枪|sao3 ma3 qiang1|súng quét mã
条码|tiao2 ma3|mã vạch
二维码|er4 wei2 ma3|mã QR
托盘|tuo1 pan2|khay; pallet
料仓|liao4 cang1|phễu chứa
料斗|liao4 dou3|máng liệu
振动盘|zhen4 dong4 pan2|phễu rung
供料|gong1 liao4|cấp phôi
取料|qu3 liao4|gắp phôi
放料|fang4 liao4|thả phôi
上料|shang4 liao4|nạp liệu
下料|xia4 liao4|lấy sản phẩm ra
缺料|que1 liao4|hết liệu
满料|man3 liao4|đầy liệu
进料|jin4 liao4|liệu vào
出料|chu1 liao4|liệu ra

# --- line equipment ---
传送带|chuan2 song4 dai4|băng tải
输送线|shu1 song4 xian4|đường vận chuyển
输送机|shu1 song4 ji1|băng tải
滚筒输送机|gun3 tong3 shu1 song4 ji1|băng tải con lăn
皮带输送机|pi2 dai4 shu1 song4 ji1|băng tải đai
链条输送机|lian4 tiao2 shu1 song4 ji1|băng tải xích
提升机|ti2 sheng1 ji1|thang nâng
移载|yi2 zai4|chuyển ngang
分拣|fen1 jian3|phân loại
堆垛机|dui1 duo4 ji1|cẩu xếp kho
码垛机|ma3 duo4 ji1|máy xếp pallet
拆垛机|chai1 duo4 ji1|máy tách lớp pallet
缠膜机|chan2 mo2 ji1|máy quấn màng
封箱机|feng1 xiang1 ji1|máy dán thùng
开箱机|kai1 xiang1 ji1|máy dựng thùng
贴标机|tie1 biao1 ji1|máy dán nhãn
喷码机|pen1 ma3 ji1|máy phun mã
打标机|da3 biao1 ji1|máy khắc mã
激光打标|ji1 guang1 da3 biao1|khắc laser
检重秤|jian3 zhong4 cheng4|cân kiểm tra trọng lượng
金属检测|jin1 shu3 jian3 ce4|dò kim loại
剔除|ti1 chu2|loại ra
挡停|dang3 ting2|chặn dừng
顶升|ding3 sheng1|nâng lên
横移|heng2 yi2|đẩy ngang
旋转台|xuan2 zhuan3 tai2|bàn quay
流水线|liu2 shui3 xian4|dây chuyền
产线|chan3 xian4|dây chuyền
装配线|zhuang1 pei4 xian4|dây lắp ráp
工位|gong1 wei4|trạm thao tác
工站|gong1 zhan4|trạm máy
节拍|jie2 pai1|nhịp chuyền
循环时间|xun2 huan2 shi2 jian1|thời gian chu kỳ
瓶颈|ping2 jing3|nút thắt
在制品|zai4 zhi4 pin3|bán thành phẩm trên chuyền
成品|cheng2 pin3|thành phẩm
原材料|yuan2 cai2 liao4|nguyên liệu
自动导引车|zi4 dong4 dao3 yin3 che1|xe tự hành; AGV
稼动率|jia4 dong4 lv4|tỷ lệ máy chạy
设备综合效率|she4 bei4 zong3 he2 xiao4 lv4|hiệu suất tổng thể thiết bị
停机|ting2 ji1|dừng máy
计划停机|ji4 hua4 ting2 ji1|dừng máy theo kế hoạch
故障时间|gu4 zhang4 shi2 jian1|thời gian sự cố
安灯|an1 deng1|đèn gọi hỗ trợ trên chuyền
看板|kan4 ban3|thẻ kanban
工单|gong1 dan1|lệnh sản xuất
工艺|gong1 yi4|quy trình công nghệ
工艺参数|gong1 yi4 can1 shu4|thông số công nghệ
作业指导书|zuo4 ye4 zhi3 dao3 shu1|hướng dẫn thao tác
点检|dian3 jian3|kiểm tra định kỳ
保养|bao3 yang3|bảo dưỡng
预防性维护|yu4 fang2 xing4 wei2 hu4|bảo trì phòng ngừa
备件|bei4 jian4|phụ tùng
易损件|yi4 sun3 jian4|chi tiết mau hỏng
入库|ru4 ku4|nhập kho
出库|chu1 ku4|xuất kho
库位|ku4 wei4|vị trí kho
工装|gong1 zhuang1|đồ gá
夹具|jia1 ju4|đồ kẹp
治具|zhi4 ju4|đồ gá
模具|mu2 ju4|khuôn
换模|huan4 mo2|thay khuôn

# --- electrical installation ---
控制柜|kong4 zhi4 gui4|tủ điều khiển
配电柜|pei4 dian4 gui4|tủ phân phối
端子|duan1 zi3|cọc đấu dây
端子排|duan1 zi3 pai2|thanh domino
接线端子|jie1 xian4 duan1 zi3|đầu đấu dây
冷压端子|leng3 ya1 duan1 zi3|đầu cos
线号|xian4 hao4|số dây
线槽|xian4 cao2|máng nhựa trong tủ
电缆|dian4 lan3|cáp điện
电缆拖链|dian4 lan3 tuo1 lian4|xích cuốn cáp
拖链|tuo1 lian4|xích máng cáp
屏蔽线|ping2 bi4 xian4|dây chống nhiễu
双绞线|shuang1 jiao3 xian4|cáp xoắn đôi
接地|jie1 di4|tiếp địa
接地电阻|jie1 di4 dian4 zu3|điện trở đất
保护接地|bao3 hu4 jie1 di4|đất bảo vệ
等电位|deng3 dian4 wei4|đẳng thế
接地铜排|jie1 di4 tong2 pai2|thanh đồng tiếp địa
零排|ling2 pai2|thanh trung tính
汇流排|hui4 liu2 pai2|thanh cái
母线|mu3 xian4|thanh cái
相线|xiang4 xian4|dây pha
中性线|zhong1 xing4 xian4|dây trung tính
短路|duan3 lu4|ngắn mạch
漏电|lou4 dian4|rò điện
绝缘|jue2 yuan2|cách điện
耐压|nai4 ya1|chịu áp thử
相序|xiang4 xu4|thứ tự pha
额定电流|e2 ding4 dian4 liu2|dòng định mức
额定电压|e2 ding4 dian4 ya1|điện áp định mức
额定功率|e2 ding4 gong1 lv4|công suất định mức
额定转速|e2 ding4 zhuan4 su4|tốc độ định mức
启动电流|qi3 dong4 dian4 liu2|dòng khởi động
载流量|zai4 liu2 liang4|dòng cho phép của dây
压降|ya1 jiang4|sụt áp
谐波|xie2 bo1|sóng hài
功率因数|gong1 lv4 yin1 shu4|hệ số công suất
无功补偿|wu2 gong1 bu3 chang2|bù công suất phản kháng
电磁兼容|dian4 ci2 jian1 rong2|tương thích điện từ
干扰|gan1 rao3|nhiễu
噪声|zao4 sheng1|ồn
磁环|ci2 huan2|vòng ferrite
风扇|feng1 shan4|quạt tủ
加热器|jia1 re4 qi4|điện trở sưởi tủ
温控器|wen1 kong4 qi4|bộ khống chế nhiệt
电动机|dian4 dong4 ji1|động cơ điện
电机|dian4 ji1|động cơ
异步电机|yi4 bu4 dian4 ji1|động cơ không đồng bộ
同步电机|tong2 bu4 dian4 ji1|động cơ đồng bộ
变频电机|bian4 pin2 dian4 ji1|động cơ dùng biến tần
星三角启动|xing1 san1 jiao3 qi3 dong4|khởi động sao-tam giác
直接启动|zhi2 jie1 qi3 dong4|khởi động trực tiếp
正反转|zheng4 fan3 zhuan4|quay thuận nghịch
上电|shang4 dian4|cấp điện
断电|duan4 dian4|cắt điện
送电|song4 dian4|đóng điện
停电|ting2 dian4|mất điện
挂牌上锁|gua4 pai2 shang4 suo3|treo thẻ khoá nguồn
试车|shi4 che1|chạy thử máy
电气原理图|dian4 qi4 yuan2 li3 tu2|sơ đồ nguyên lý điện
接线图|jie1 xian4 tu2|sơ đồ đấu dây
端子图|duan1 zi3 tu2|sơ đồ domino
布置图|bu4 zhi4 tu2|bản vẽ bố trí
电缆清册|dian4 lan3 qing1 ce4|bảng kê cáp
材料表|cai2 liao4 biao3|bảng vật tư
点表|dian3 biao3|bảng tín hiệu
原理图|yuan2 li3 tu2|sơ đồ nguyên lý

# --- networks and safety ---
以太网|yi3 tai4 wang3|Ethernet
交换机|jiao1 huan4 ji1|switch
工业交换机|gong1 ye4 jiao1 huan4 ji1|switch công nghiệp
网关|wang3 guan1|gateway
路由器|lu2 you2 qi4|router
串口|chuan4 kou3|cổng nối tiếp
串口服务器|chuan4 kou3 fu2 wu4 qi4|bộ chuyển cổng nối tiếp
现场总线|xian4 chang3 zong3 xian4|mạng hiện trường
子网掩码|zi3 wang3 yan3 ma3|subnet mask
端口号|duan1 kou3 hao4|số cổng
站地址|zhan4 di4 zhi3|địa chỉ trạm
节点|jie2 dian3|nút mạng
协议|xie2 yi4|giao thức
协议转换|xie2 yi4 zhuan3 huan4|chuyển giao thức
光纤|guang1 xian1|sợi quang
光电转换器|guang1 dian4 zhuan3 huan4 qi4|bộ chuyển quang-điện
冗余环网|rong2 yu2 huan2 wang3|mạng vòng dự phòng
安全光幕|an1 quan2 guang1 mu4|rèm quang an toàn
安全光栅|an1 quan2 guang1 shan1|hàng rào quang an toàn
安全门|an1 quan2 men2|cửa an toàn
安全门锁|an1 quan2 men2 suo3|khoá cửa an toàn
安全地毯|an1 quan2 di4 tan3|thảm an toàn
双手按钮|shuang1 shou3 an4 niu3|nút hai tay
急停回路|ji2 ting2 hui2 lu4|mạch dừng khẩn
安全回路|an1 quan2 hui2 lu4|mạch an toàn
功能安全|gong1 neng2 an1 quan2|an toàn chức năng
安全完整性等级|an1 quan2 wan2 zheng3 xing4 deng3 ji2|mức toàn vẹn an toàn
性能等级|xing4 neng2 deng3 ji2|mức hiệu năng an toàn
故障安全|gu4 zhang4 an1 quan2|hỏng về trạng thái an toàn
防护等级|fang2 hu4 deng3 ji2|cấp bảo vệ vỏ
防爆|fang2 bao4|phòng nổ
本安|ben3 an1|an toàn bản chất
隔爆|ge2 bao4|vỏ chịu nổ
增安|zeng1 an1|tăng cường an toàn
正压防爆|zheng4 ya1 fang2 bao4|phòng nổ duy trì áp dương
危险区域|wei1 xian3 qu1 yu4|vùng nguy hiểm
温度组别|wen1 du4 zu3 bie2|nhóm nhiệt độ bề mặt
气体组别|qi4 ti3 zu3 bie2|nhóm khí nổ
粉尘|fen3 chen2|bụi
防尘|fang2 chen2|chống bụi
防水|fang2 shui3|chống nước

# --- documents and maintenance words ---
注意事项|zhu4 yi4 shi4 xiang4|mục cần chú ý
故障排除|gu4 zhang4 pai2 chu2|xử lý sự cố
故障现象|gu4 zhang4 xian4 xiang4|hiện tượng sự cố
故障原因|gu4 zhang4 yuan2 yin1|nguyên nhân sự cố
处理方法|chu3 li3 fang1 fa3|cách xử lý
解决方法|jie3 jue2 fang1 fa3|cách khắc phục
可能原因|ke3 neng2 yuan2 yin1|nguyên nhân có thể
更换|geng1 huan4|thay thế
调整|tiao2 zheng3|chỉnh
安装|an1 zhuang1|lắp đặt
安装尺寸|an1 zhuang1 chi3 cun4|kích thước lắp
接线|jie1 xian4|đấu dây
通电前检查|tong1 dian4 qian2 jian3 cha2|kiểm tra trước khi cấp điện
验收|yan4 shou1|nghiệm thu
验收标准|yan4 shou1 biao1 zhun3|tiêu chí nghiệm thu
工厂验收|gong1 chang3 yan4 shou1|nghiệm thu tại xưởng
现场验收|xian4 chang3 yan4 shou1|nghiệm thu tại công trình
日常保养|ri4 chang2 bao3 yang3|bảo dưỡng hằng ngày
定期保养|ding4 qi1 bao3 yang3|bảo dưỡng định kỳ
润滑|run4 hua2|bôi trơn
润滑脂|run4 hua2 zhi1|mỡ bôi trơn
润滑油|run4 hua2 you2|dầu bôi trơn
环境温度|huan2 jing4 wen1 du4|nhiệt độ môi trường
环境湿度|huan2 jing4 shi1 du4|độ ẩm môi trường
外形尺寸|wai4 xing2 chi3 cun4|kích thước ngoài
重量|zhong4 liang4|khối lượng
消耗功率|xiao1 hao4 gong1 lv4|công suất tiêu thụ
版本|ban3 ben3|phiên bản
修订|xiu1 ding4|sửa đổi
审核|shen3 he2|duyệt
批准|pi1 zhun3|phê duyệt
编制|bian1 zhi4|người lập
校对|jiao4 dui4|soát
操作步骤|cao1 zuo4 bu4 zhou4|các bước thao tác
维护手册|wei2 hu4 shou3 ce4|sổ tay bảo trì
操作手册|cao1 zuo4 shou3 ce4|sổ tay vận hành
图号|tu2 hao4|số bản vẽ
页码|ye4 ma3|số trang
目录|mu4 lu4|mục lục
附录|fu4 lu4|phụ lục
参见|can1 jian4|xem thêm
参考|can1 kao3|tham khảo

# --- names seen on Chinese equipment ---
西门子|xi1 men2 zi3|Siemens
三菱|san1 ling2|Mitsubishi
欧姆龙|ou1 mu3 long2|Omron
施耐德|shi1 nai4 de2|Schneider
松下|song1 xia4|Panasonic
基恩士|ji1 en1 shi4|Keyence
倍福|bei4 fu2|Beckhoff
罗克韦尔|luo2 ke4 wei2 er3|Rockwell
发那科|fa1 na4 ke1|Fanuc
安川|an1 chuan1|Yaskawa
台达|tai2 da2|Delta
信捷|xin4 jie2|Xinje
汇川|hui4 chuan1|Inovance
埃斯顿|ai1 si1 dun4|Estun
英威腾|ying1 wei1 teng2|Invt
和利时|he2 li4 shi2|HollySys
中控|zhong1 kong4|phòng điều khiển trung tâm

# --- nhãn trên HMI dây lắp ráp (nghĩa viết lại, không chép bản dịch máy) ---
点位|dian3 wei4|điểm dạy; vị trí đã lưu
撕膜|si1 mo2|xé màng bảo vệ
保压|bao3 ya1|giữ áp
待料|dai4 liao4|chờ liệu
要料|yao4 liao4|gọi liệu; xin phôi từ trạm trước
抛料|pao1 liao4|loại phế
复检|fu4 jian3|kiểm lại
预压|yu4 ya1|ép sơ bộ
空跑|kong1 pao3|chạy không
压印|ya1 yin4|dập nổi
下压|xia4 ya1|ép xuống
投料|tou2 liao4|cấp liệu
过站|guo4 zhan4|qua trạm
前站|qian2 zhan4|trạm trước
后站|hou4 zhan4|trạm sau
上站|shang4 zhan4|trạm trên
料站|liao4 zhan4|trạm liệu
单站|dan1 zhan4|một trạm
站位|zhan4 wei4|vị trí trạm
站名|zhan4 ming2|tên trạm
线别|xian4 bie2|mã chuyền
线体|xian4 ti3|thân chuyền
机台|ji1 tai2|máy
总控|zong3 kong4|điều khiển chung
缩回|suo1 hui2|thu về
伸出|shen1 chu1|đưa ra
轴号|zhou2 hao4|số trục
多轴|duo1 zhou2|nhiều trục
单轴|dan1 zhou2|một trục
两轴|liang3 zhou2|hai trục
三轴|san1 zhou2|ba trục
轴数|zhou2 shu4|số trục
零位|ling2 wei4|vị trí không
超限|chao1 xian4|vượt giới hạn
回位|hui2 wei4|về vị trí
绝对运动|jue2 dui4 yun4 dong4|chạy tuyệt đối
相对运动|xiang1 dui4 yun4 dong4|chạy tương đối
寸进|cun4 jin4|nhích; chạy inch
伺服使能|si4 fu2 shi3 neng2|bật servo
励磁|li4 ci2|kích từ
脉宽|mai4 kuan1|độ rộng xung
电子齿轮|dian4 zi3 chi3 lun2|bánh răng điện tử
旋转中心|xuan2 zhuan3 zhong1 xin1|tâm quay
板卡|ban3 ka3|card điều khiển
轴卡|zhou2 ka3|card trục
控制卡|kong4 zhi4 ka3|card điều khiển
运动控制卡|yun4 dong4 kong4 zhi4 ka3|card điều khiển chuyển động
网口|wang3 kou3|cổng mạng
网线|wang3 xian4|cáp mạng
卡号|ka3 hao4|số card
电平|dian4 ping2|mức logic
光栅|guang1 shan1|rèm quang
蜂鸣|feng1 ming2|còi
塔灯|ta3 deng1|đèn tháp
黄灯|huang2 deng1|đèn vàng
端子板|duan1 zi3 ban3|bảng đầu cực
吸嘴|xi1 zui3|đầu hút
料盘|liao4 pan2|khay liệu
载具|zai4 ju4|đồ gá mang phôi
压头|ya1 tou2|đầu ép
升降气缸|sheng1 jiang4 qi4 gang1|xi lanh nâng hạ
顶升气缸|ding3 sheng1 qi4 gang1|xi lanh nâng
夹爪气缸|jia1 zhua3 qi4 gang1|xi lanh kẹp
侧推气缸|ce4 tui1 qi4 gang1|xi lanh đẩy ngang
破真空|po4 zhen1 kong1|phá chân không
蓝膜|lan2 mo2|màng xanh
吸膜|xi1 mo2|hút màng
铜线|tong2 xian4|dây đồng
背光板|bei4 guang1 ban3|tấm đèn nền
防呆|fang2 dai1|chống nhầm
良率|liang2 lv4|tỷ lệ đạt
容差|rong2 cha1|dung sai
延时|yan2 shi2|trễ
写入|xie3 ru4|ghi xuống thiết bị
通信|tong1 xin4|truyền thông giữa các máy
配置|pei4 zhi4|cấu hình máy
阀|fa2|van khí hoặc dầu
模组|mo2 zu3|cụm cơ khí
阻挡|zu3 dang3|chặn phôi
失败|shi1 bai4|thao tác thất bại
启用|qi3 yong4|bật
运动|yun4 dong4|chuyển động của trục
元件|yuan2 jian4|phần tử trên PLC
相机|xiang4 ji1|camera
报警信息|bao4 jing3 xin4 xi1|thông tin báo động
报警代码|bao4 jing3 dai4 ma3|mã báo động
报警级别|bao4 jing3 ji2 bie2|mức báo động
错误信息|cuo4 wu4 xin4 xi1|thông báo lỗi
扫码站|sao3 ma3 zhan4|trạm quét mã
保压站|bao3 ya1 zhan4|trạm giữ áp
撕膜站|si1 mo2 zhan4|trạm xé màng
待料站|dai4 liao4 zhan4|trạm chờ liệu
组装站|zu3 zhuang1 zhan4|trạm lắp ráp
上料站|shang4 liao4 zhan4|trạm nạp liệu
点胶站|dian3 jiao1 zhan4|trạm nhả keo
顶升站|ding3 sheng1 zhan4|trạm nâng
缓冲站|huan3 chong1 zhan4|trạm đệm
转盘站|zhuan4 pan2 zhan4|trạm bàn xoay
机械手站|ji1 xie4 shou3 zhan4|trạm tay máy
总控站|zong3 kong4 zhan4|trạm điều khiển chung
组装待料站|zu3 zhuang1 dai4 liao4 zhan4|trạm lắp ráp chờ liệu
撕膜待料站|si1 mo2 dai4 liao4 zhan4|trạm xé màng chờ liệu
原点信号|yuan2 dian3 xin4 hao4|tín hiệu gốc
正限位信号|zheng4 xian4 wei4 xin4 hao4|tín hiệu giới hạn dương
负限位信号|fu4 xian4 wei4 xin4 hao4|tín hiệu giới hạn âm
到位信号|dao4 wei4 xin4 hao4|tín hiệu đã tới vị trí
报警信号|bao4 jing3 xin4 hao4|tín hiệu báo động
联机信号|lian2 ji1 xin4 hao4|tín hiệu liên máy
握手信号|wo4 shou3 xin4 hao4|tín hiệu bắt tay
输入信号|shu1 ru4 xin4 hao4|tín hiệu ngõ vào
输出信号|shu1 chu1 xin4 hao4|tín hiệu ngõ ra
要料信号|yao4 liao4 xin4 hao4|tín hiệu gọi liệu
从机|cong2 ji1|máy tớ
掉电|diao4 dian4|mất điện
锁存|suo3 cun2|chốt tín hiệu
非标|fei1 biao1|phi tiêu chuẩn
清错|qing1 cuo4|xoá lỗi
回传|hui2 chuan2|trả dữ liệu về
存图|cun2 tu2|lưu ảnh
启停|qi3 ting2|chạy và dừng
步进|bu4 jin4|chạy bước
异或|yi4 huo4|phép XOR
取反|qu3 fan3|đảo mức
按位|an4 wei4|theo từng bit
卡扣|ka3 kou4|chốt gài
拨料|bo1 liao4|gạt liệu
压料|ya1 liao4|ép liệu
做料|zuo4 liao4|gia công phôi
假料|jia3 liao4|phôi giả
真料|zhen1 liao4|phôi thật
仓满|cang1 man3|kho đầy
抛掉|pao1 diao4|loại bỏ
接反|jie1 fan3|đấu ngược
色灯|se4 deng1|đèn báo
内环|nei4 huan2|vòng trong
外环|wai4 huan2|vòng ngoài
单控|dan1 kong4|điều khiển riêng
双控|shuang1 kong4|điều khiển kép
中速|zhong1 su4|tốc độ trung bình
全自动|quan2 zi4 dong4|hoàn toàn tự động
速度模式|su4 du4 mo2 shi4|chế độ tốc độ
下相机|xia4 xiang4 ji1|camera dưới
上相机|shang4 xiang4 ji1|camera trên
平移|ping2 yi2|dịch ngang
拉绳开关|la1 sheng2 kai1 guan1|công tắc dây kéo
供料盘|gong1 liao4 pan2|khay cấp liệu
进料仓|jin4 liao4 cang1|kho liệu vào
出料仓|chu1 liao4 cang1|kho liệu ra
极限信号|ji2 xian4 xin4 hao4|tín hiệu giới hạn
对刀仪|dui4 dao1 yi2|dụng cụ set dao
取料气缸|qu3 liao4 qi4 gang1|xi lanh gắp
流水线电机|liu2 shui3 xian4 dian4 ji1|động cơ băng tải
平移电机|ping2 yi2 dian4 ji1|động cơ dịch ngang
撕膜电机|si1 mo2 dian4 ji1|động cơ xé màng
撕膜升降气缸|si1 mo2 sheng1 jiang4 qi4 gang1|xi lanh nâng cụm xé màng
撕膜旋转气缸|si1 mo2 xuan2 zhuan3 qi4 gang1|xi lanh xoay cụm xé màng
撕膜夹爪气缸|si1 mo2 jia1 zhua3 qi4 gang1|xi lanh kẹp xé màng
撕膜侧推气缸|si1 mo2 ce4 tui1 qi4 gang1|xi lanh đẩy ngang xé màng
压印载具|ya1 yin4 zai4 ju4|đồ gá dập
雷赛|lei2 sai4|Leadshine
凌华|ling2 hua2|ADLINK
大恒|da4 heng2|Daheng
""".strip()


EXAMPLES = {
    "急停": ("按下急停后，必须旋出并复位才能重新启动。", "Sau khi nhấn dừng khẩn, phải xoá nút ra và reset mới chạy lại được."),
    "气缸未到位": ("气缸未到位，请检查磁性开关和气源。", "Xi lanh chưa tới vị trí, hãy kiểm tra công tắc từ và nguồn khí."),
    "变频器": ("变频器显示过流故障。", "Biến tần báo lỗi quá dòng."),
    "回原点": ("上电后先回原点，再切换到自动。", "Sau khi cấp điện hãy về gốc, rồi chuyển sang tự động."),
    "伺服报警": ("伺服报警，查看驱动器上的故障代码。", "Servo báo động, xem mã lỗi trên drive."),
    "配方": ("调用配方 3 后，设定速度和温度一起改变。", "Gọi recipe 3 thì tốc độ đặt và nhiệt độ đổi theo."),
    "安全门": ("安全门打开时，禁止启动。", "Khi cửa an toàn mở thì không cho khởi động."),
    "接近开关": ("接近开关没有信号，工件可能没到位。", "Cảm biến tiệm cận không có tín hiệu, phôi có thể chưa tới vị trí."),
    "挂牌上锁": ("维修前先挂牌上锁，确认断电。", "Trước khi sửa hãy treo thẻ khoá nguồn và xác nhận đã cắt điện."),
    "变送器": ("压力变送器输出 4 到 20 毫安。", "Transmitter áp suất ra 4–20 mA."),
    "要料": ("后站要料后，前站才放行载具。", "Trạm sau gọi liệu thì trạm trước mới nhả đồ gá."),
    "撕膜": ("撕膜气缸未缩回，禁止取料。", "Xi lanh xé màng chưa thu về thì không được gắp."),
}


def load_terms() -> list[tuple[str, str, list[str], list[tuple[str, str]]]]:
    syl = re.compile(r"^[a-zü:v]+[1-5]$")
    merged: dict[tuple[str, str], list[str]] = {}
    order: list[tuple[str, str]] = []
    for raw in TERMS.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) != 3:
            raise SystemExit(f"Dòng từ sai định dạng: {line}")
        simp, py, gloss = parts
        if not any("\u3400" <= ch <= "\u9fff" for ch in simp):
            raise SystemExit(f"Thiếu chữ Hán: {line}")
        syllables = py.split()
        bad = [s for s in syllables if not syl.match(s)]
        if bad or len(syllables) != len(list(simp)):
            # Brands and phrases can include digits? No. Length must match chars.
            raise SystemExit(f"Pinyin không khớp chữ: {simp} / {py} / {bad}")
        senses = []
        seen: set[str] = set()
        for sense in gloss.split(";"):
            sense = " ".join(sense.split())
            if sense and sense.casefold() not in seen:
                seen.add(sense.casefold())
                senses.append(sense)
        if not senses:
            raise SystemExit(f"Thiếu nghĩa: {line}")
        key = (simp, py)
        if key not in merged:
            merged[key] = []
            order.append(key)
        for sense in senses:
            if sense.casefold() not in {s.casefold() for s in merged[key]}:
                merged[key].append(sense)
    out = []
    for key in order:
        simp, py = key
        example = EXAMPLES.get(simp)
        examples = [example] if example else []
        out.append((simp, py, merged[key], examples))
    return out


if __name__ == "__main__":
    rows = load_terms()
    print(f"{len(rows)} Chinese automation entries")
