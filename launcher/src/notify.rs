// Thông báo trên máy tính (Windows 10/11), chỉ dùng API có sẵn, không crate.
// • Trang Flowsup tính sẵn lịch ~45 ngày tới, mỗi dòng "ngày<TAB>tiêu đề<TAB>nội dung", gửi lên /notify → notify.tsv.
// • `Flowsup.exe --notify` đọc file đó, lấy dòng của hôm nay (và hôm qua, phòng máy tắt), bỏ dòng đã báo
//   (notified.txt), rồi hiện MỘT toast của Windows (WinRT ToastNotificationManager). Toast nằm lại trong
//   trung tâm thông báo nếu người dùng chưa xem; bấm vào thì mở Flowsup (giao thức flowsup:).
// • Tác vụ hằng ngày của Windows (8:00, và 2 phút sau khi đăng nhập; máy tắt lúc 8:00 thì chạy bù khi mở máy)
//   gọi `--notify`, nên thông báo vẫn tới khi app đang đóng.
use std::collections::HashSet;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Command;

use crate::{today, wide, Guid, APP};

pub const TASK: &str = "Flowsup Notify";
const NO_WINDOW: u32 = 0x0800_0000;                                                  // CREATE_NO_WINDOW

#[link(name = "kernel32")]
extern "system" {
    fn LoadLibraryW(name: *const u16) -> isize;
    fn GetProcAddress(m: isize, name: *const u8) -> isize;
}

/// Ngày hôm qua (YYYY-MM-DD) từ chuỗi ngày hôm nay.
fn yesterday(t: &str) -> String {
    let (mut y, mut m, mut d): (i32, i32, i32) = (t[..4].parse().unwrap_or(0), t[5..7].parse().unwrap_or(1), t[8..].parse().unwrap_or(1));
    d -= 1;
    if d == 0 {
        m -= 1; if m == 0 { m = 12; y -= 1; }
        d = match m { 2 => if (y % 4 == 0 && y % 100 != 0) || y % 400 == 0 { 29 } else { 28 }, 4 | 6 | 9 | 11 => 30, _ => 31 };
    }
    format!("{y:04}-{m:02}-{d:02}")
}

fn xml_escape(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;") }

/// Đọc lịch, chọn dòng cần báo hôm nay, hiện toast.
pub fn run(dir: &Path) {
    let t = today(); let y = yesterday(&t);
    let sent_file = dir.join("notified.txt");
    let sent = fs::read_to_string(&sent_file).unwrap_or_default();
    let seen: HashSet<&str> = sent.lines().collect();
    let plan = fs::read_to_string(dir.join("notify.tsv")).unwrap_or_default();
    let todo: Vec<(&str, &str)> = plan.lines().filter_map(|l| {
        let mut p = l.splitn(3, '\t');
        let (d, title, body) = (p.next()?, p.next()?, p.next()?);
        ((d == t || d == y) && !seen.contains(&*format!("{title}\t{body}"))).then_some((title, body))
    }).collect();
    if todo.is_empty() { return; }
    let lines: String = if todo.len() == 1 {
        format!("<text>{}</text><text>{}</text>", xml_escape(todo[0].0), xml_escape(todo[0].1))
    } else {
        format!("<text>{} việc cần để ý</text>", todo.len())
            + &todo.iter().take(4).map(|(a, b)| format!("<text>{}. {}</text>", xml_escape(a), xml_escape(b))).collect::<String>()
    };
    let xml = format!(r#"<toast launch="flowsup:open" activationType="protocol"><visual><binding template="ToastGeneric">{lines}</binding></visual></toast>"#);
    if toast(&xml) {
        // ghi "đã báo" sau khi Windows nhận toast; giữ 300 dòng gần nhất
        let mut keep: Vec<String> = sent.lines().map(String::from).collect();
        keep.extend(todo.iter().map(|(a, b)| format!("{a}\t{b}")));
        let _ = fs::write(&sent_file, keep[keep.len().saturating_sub(300)..].join("\n"));
    }
}

// ----- WinRT tối thiểu: gọi thẳng bảng hàm của các giao diện COM -----
type Obj = *mut *const usize;
const IID_MANAGER: Guid = Guid { a: 0x50AC103F, b: 0xD235, c: 0x4598, d: [0xBB, 0xEF, 0x98, 0xFE, 0x4D, 0x1A, 0x3A, 0xD4] };   // IToastNotificationManagerStatics
const IID_FACTORY: Guid = Guid { a: 0x04124B20, b: 0x82C6, c: 0x4229, d: [0xB1, 0x09, 0xFD, 0x9E, 0xD4, 0x66, 0x2B, 0x53] };   // IToastNotificationFactory
const IID_XMLIO: Guid = Guid { a: 0x6CD0E74E, b: 0xEE65, c: 0x4489, d: [0x9E, 0xBF, 0xCA, 0x43, 0xE8, 0x7B, 0xA6, 0x37] };     // IXmlDocumentIO
const IID_XMLDOC: Guid = Guid { a: 0xF7F3A506, b: 0x1E87, c: 0x42D6, d: [0xBC, 0xFB, 0xB8, 0xC8, 0x09, 0xFA, 0x54, 0x94] };    // IXmlDocument

unsafe fn slot<F: Copy>(o: Obj, n: usize) -> F { std::mem::transmute_copy(&*(*o).add(n)) }
unsafe fn release(o: Obj) { if !o.is_null() { slot::<extern "system" fn(Obj) -> u32>(o, 2)(o); } }
unsafe fn query(o: Obj, iid: &Guid) -> Obj {
    let mut out: Obj = std::ptr::null_mut();
    slot::<extern "system" fn(Obj, *const Guid, *mut Obj) -> i32>(o, 0)(o, iid, &mut out);
    out
}

/// Đưa một toast cho Windows. Trả về true nếu Windows nhận.
fn toast(xml: &str) -> bool {
    unsafe {
        let lib = LoadLibraryW(wide("combase.dll").as_ptr());
        if lib == 0 { return false; }
        let f = |n: &[u8]| GetProcAddress(lib, n.as_ptr());
        let (init, factory, activate, mk, del) = (f(b"RoInitialize\0"), f(b"RoGetActivationFactory\0"), f(b"RoActivateInstance\0"),
                                                  f(b"WindowsCreateString\0"), f(b"WindowsDeleteString\0"));
        if [init, factory, activate, mk, del].contains(&0) { return false; }
        let init: extern "system" fn(u32) -> i32 = std::mem::transmute(init);
        let factory: extern "system" fn(isize, *const Guid, *mut Obj) -> i32 = std::mem::transmute(factory);
        let activate: extern "system" fn(isize, *mut Obj) -> i32 = std::mem::transmute(activate);
        let mk: extern "system" fn(*const u16, u32, *mut isize) -> i32 = std::mem::transmute(mk);
        let del: extern "system" fn(isize) -> i32 = std::mem::transmute(del);
        let hs = |s: &str| { let w: Vec<u16> = s.encode_utf16().collect(); let mut h = 0isize; mk(w.as_ptr(), w.len() as u32, &mut h); h };
        init(1);                                                                        // RO_INIT_MULTITHREADED

        let names = [hs("Windows.UI.Notifications.ToastNotificationManager"), hs("Windows.UI.Notifications.ToastNotification"),
                     hs("Windows.Data.Xml.Dom.XmlDocument"), hs(xml), hs(APP)];
        let (mut mgr, mut fac, mut inst, mut notifier, mut note): (Obj, Obj, Obj, Obj, Obj) =
            (std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut());
        let (mut io, mut doc): (Obj, Obj) = (std::ptr::null_mut(), std::ptr::null_mut());
        let ok = factory(names[0], &IID_MANAGER, &mut mgr) == 0
            && factory(names[1], &IID_FACTORY, &mut fac) == 0
            && activate(names[2], &mut inst) == 0
            && { io = query(inst, &IID_XMLIO); doc = query(inst, &IID_XMLDOC); !io.is_null() && !doc.is_null() }
            && slot::<extern "system" fn(Obj, isize) -> i32>(io, 6)(io, names[3]) == 0                      // LoadXml
            && slot::<extern "system" fn(Obj, isize, *mut Obj) -> i32>(mgr, 7)(mgr, names[4], &mut notifier) == 0   // CreateToastNotifierWithId
            && slot::<extern "system" fn(Obj, Obj, *mut Obj) -> i32>(fac, 6)(fac, doc, &mut note) == 0         // CreateToastNotification
            && slot::<extern "system" fn(Obj, Obj) -> i32>(notifier, 6)(notifier, note) == 0;                  // Show
        for o in [note, notifier, doc, io, inst, fac, mgr] { release(o); }
        for h in names { del(h); }
        ok
    }
}

/// Đăng ký (hoặc cập nhật) mọi thứ Windows cần, chỉ chạy lại khi đường dẫn exe đổi:
/// tên + icon của toast (AppUserModelId "Flowsup"), giao thức flowsup: để bấm toast mở app, và tác vụ hằng ngày.
pub fn ensure_task(local: &Path, name: &str, force: bool) -> bool {
    let Ok(exe) = std::env::current_exe() else { return false };
    let mark = local.join("task.txt");
    let stamp = format!("v2\t{name}\t{}", exe.display());
    if !force && fs::read_to_string(&mark).map_or(false, |s| s == stamp) { return true; }
    let reg = |key: &str, val: Option<&str>, data: &str| Command::new("reg")
        .args(["add", &format!(r"HKCU\Software\Classes\{key}")]).args(match val { Some(v) => vec!["/v", v], None => vec!["/ve"] })
        .args(["/d", data, "/f"]).creation_flags(NO_WINDOW).status().map_or(false, |s| s.success());
    let ico = exe.with_file_name("flowsup.ico");
    let launch = format!("\"{}\"", exe.display());
    let mut ok = reg(r"AppUserModelId\Flowsup", Some("DisplayName"), APP)
        && (!ico.is_file() || reg(r"AppUserModelId\Flowsup", Some("IconUri"), &ico.to_string_lossy()))
        && reg("flowsup", None, "URL:Flowsup") && reg("flowsup", Some("URL Protocol"), "")
        && reg(r"flowsup\shell\open\command", None, &launch);

    let user = xml_escape(&format!("{}\\{}", std::env::var("USERDOMAIN").unwrap_or_default(), std::env::var("USERNAME").unwrap_or_default()));
    let xml = format!(r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Flowsup: nhắc khoản sắp đến hạn, cảnh báo có thể thiếu tiền, nhắc buffer cuối tháng.</Description></RegistrationInfo>
  <Triggers>
    <CalendarTrigger><StartBoundary>2026-01-01T08:00:00</StartBoundary><ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger>
    <LogonTrigger><UserId>{user}</UserId><Delay>PT2M</Delay></LogonTrigger>
  </Triggers>
  <Principals><Principal id="Author"><UserId>{user}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable><ExecutionTimeLimit>PT10M</ExecutionTimeLimit><Enabled>true</Enabled>
  </Settings>
  <Actions Context="Author"><Exec><Command>{}</Command><Arguments>--notify</Arguments></Exec></Actions>
</Task>"#, xml_escape(&exe.to_string_lossy()));
    let file = local.join("task.xml");
    let bytes: Vec<u8> = [0xFEFFu16].into_iter().chain(xml.encode_utf16()).flat_map(u16::to_le_bytes).collect();   // UTF-16 có BOM
    ok = ok && fs::write(&file, bytes).is_ok()
        && Command::new("schtasks").args(["/Create", "/F", "/TN", name, "/XML"]).arg(&file)
            .creation_flags(NO_WINDOW).status().map_or(false, |s| s.success());
    let _ = fs::remove_file(&file);
    if ok { let _ = fs::write(&mark, stamp); }
    ok
}
