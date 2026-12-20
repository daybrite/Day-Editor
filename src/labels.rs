// Copyright © The Daybrite Project, SPDX-License-Identifier: MPL-2.0
use crate::res;
pub fn labels() -> serde_json::Value {
    let mut labels = serde_json::Map::new();
    labels.insert("app_title".into(), res::str::app_title().format().into());
    labels.insert("file_menu".into(), res::str::file_menu().format().into());
    labels.insert("edit_menu".into(), res::str::edit_menu().format().into());
    labels.insert("view_menu".into(), res::str::view_menu().format().into());
    labels.insert("new_doc".into(), res::str::new_doc().format().into());
    labels.insert("open".into(), res::str::open().format().into());
    labels.insert("save".into(), res::str::save().format().into());
    labels.insert("save_as".into(), res::str::save_as().format().into());
    labels.insert("save_all".into(), res::str::save_all().format().into());
    labels.insert("close".into(), res::str::close().format().into());
    labels.insert("close_all".into(), res::str::close_all().format().into());
    labels.insert(
        "duplicate_doc".into(),
        res::str::duplicate_doc().format().into(),
    );
    labels.insert("reopen".into(), res::str::reopen().format().into());
    labels.insert("recent".into(), res::str::recent().format().into());
    labels.insert(
        "clear_recent".into(),
        res::str::clear_recent().format().into(),
    );
    labels.insert("restore".into(), res::str::restore().format().into());
    labels.insert("examples".into(), res::str::examples().format().into());
    labels.insert("outline".into(), res::str::outline().format().into());
    labels.insert("no_outline".into(), res::str::no_outline().format().into());
    labels.insert("workspace".into(), res::str::workspace().format().into());
    labels.insert("documents".into(), res::str::documents().format().into());
    labels.insert("sidebar".into(), res::str::sidebar().format().into());
    labels.insert("editor".into(), res::str::editor().format().into());
    labels.insert("untitled".into(), res::str::untitled().format().into());
    labels.insert("copy_name".into(), res::str::copy_name().format().into());
    labels.insert("unsaved".into(), res::str::unsaved().format().into());
    labels.insert("saved".into(), res::str::saved().format().into());
    labels.insert("cancel".into(), res::str::cancel().format().into());
    labels.insert("discard".into(), res::str::discard().format().into());
    labels.insert(
        "confirm_close".into(),
        res::str::confirm_close().format().into(),
    );
    labels.insert(
        "confirm_revert".into(),
        res::str::confirm_revert().format().into(),
    );
    labels.insert("open_error".into(), res::str::open_error().format().into());
    labels.insert("save_error".into(), res::str::save_error().format().into());
    labels.insert("save_limit".into(), res::str::save_limit().format().into());
    labels.insert("conflict".into(), res::str::conflict().format().into());
    labels.insert(
        "restore_error".into(),
        res::str::restore_error().format().into(),
    );
    labels.insert("recovered".into(), res::str::recovered().format().into());
    labels.insert(
        "unavailable".into(),
        res::str::unavailable().format().into(),
    );
    labels.insert(
        "file_actions".into(),
        res::str::file_actions().format().into(),
    );
    labels.insert("undo".into(), res::str::undo().format().into());
    labels.insert("redo".into(), res::str::redo().format().into());
    labels.insert("find".into(), res::str::find().format().into());
    labels.insert("replace".into(), res::str::replace().format().into());
    labels.insert(
        "replace_all".into(),
        res::str::replace_all().format().into(),
    );
    labels.insert("previous".into(), res::str::previous().format().into());
    labels.insert("next".into(), res::str::next().format().into());
    labels.insert("match_case".into(), res::str::match_case().format().into());
    labels.insert("whole_word".into(), res::str::whole_word().format().into());
    labels.insert("regex".into(), res::str::regex().format().into());
    labels.insert("invalid".into(), res::str::invalid().format().into());
    labels.insert("matches".into(), res::str::matches().format().into());
    labels.insert("go_to".into(), res::str::go_to().format().into());
    labels.insert("go".into(), res::str::go().format().into());
    labels.insert("add_cursor".into(), res::str::add_cursor().format().into());
    labels.insert(
        "single_cursor".into(),
        res::str::single_cursor().format().into(),
    );
    labels.insert(
        "duplicate_line".into(),
        res::str::duplicate_line().format().into(),
    );
    labels.insert(
        "toggle_comment".into(),
        res::str::toggle_comment().format().into(),
    );
    labels.insert("select_all".into(), res::str::select_all().format().into());
    labels.insert("indent".into(), res::str::indent().format().into());
    labels.insert("outdent".into(), res::str::outdent().format().into());
    labels.insert("bold".into(), res::str::bold().format().into());
    labels.insert("italic".into(), res::str::italic().format().into());
    labels.insert("link".into(), res::str::link().format().into());
    labels.insert("heading".into(), res::str::heading().format().into());
    labels.insert("code".into(), res::str::code().format().into());
    labels.insert("settings".into(), res::str::settings().format().into());
    labels.insert("appearance".into(), res::str::appearance().format().into());
    labels.insert("system".into(), res::str::system().format().into());
    labels.insert("daylight".into(), res::str::daylight().format().into());
    labels.insert("midnight".into(), res::str::midnight().format().into());
    labels.insert("sepia".into(), res::str::sepia().format().into());
    labels.insert("forest".into(), res::str::forest().format().into());
    labels.insert("font_size".into(), res::str::font_size().format().into());
    labels.insert("font".into(), res::str::font().format().into());
    labels.insert("mono".into(), res::str::mono().format().into());
    labels.insert("sans".into(), res::str::sans().format().into());
    labels.insert("serif".into(), res::str::serif().format().into());
    labels.insert("wrap".into(), res::str::wrap().format().into());
    labels.insert("numbers".into(), res::str::numbers().format().into());
    labels.insert("spelling".into(), res::str::spelling().format().into());
    labels.insert("spell_hint".into(), res::str::spell_hint().format().into());
    labels.insert("tab_size".into(), res::str::tab_size().format().into());
    labels.insert("syntax".into(), res::str::syntax().format().into());
    labels.insert("highlights".into(), res::str::highlights().format().into());
    labels.insert(
        "highlight_help".into(),
        res::str::highlight_help().format().into(),
    );
    labels.insert(
        "highlight_color".into(),
        res::str::highlight_color().format().into(),
    );
    labels.insert("keyword".into(), res::str::keyword().format().into());
    labels.insert(
        "string_color".into(),
        res::str::string_color().format().into(),
    );
    labels.insert("reset".into(), res::str::reset().format().into());
    labels.insert("focus".into(), res::str::focus().format().into());
    labels.insert("exit_focus".into(), res::str::exit_focus().format().into());
    labels.insert("line".into(), res::str::line().format().into());
    labels.insert("column".into(), res::str::column().format().into());
    labels.insert("words".into(), res::str::words().format().into());
    labels.insert("characters".into(), res::str::characters().format().into());
    labels.insert("cursors".into(), res::str::cursors().format().into());
    labels.insert("selection".into(), res::str::selection().format().into());
    labels.insert(
        "line_ending".into(),
        res::str::line_ending().format().into(),
    );
    labels.insert("encoding".into(), res::str::encoding().format().into());
    labels.insert("utf8".into(), res::str::utf8().format().into());
    labels.insert("bom".into(), res::str::bom().format().into());
    labels.insert("lf".into(), res::str::lf().format().into());
    labels.insert("crlf".into(), res::str::crlf().format().into());
    labels.insert("cr".into(), res::str::cr().format().into());
    labels.insert("plain".into(), res::str::plain().format().into());
    labels.insert("markdown".into(), res::str::markdown().format().into());
    labels.insert("json".into(), res::str::json().format().into());
    labels.insert("file_name".into(), res::str::file_name().format().into());
    labels.insert("download".into(), res::str::download().format().into());
    labels.insert(
        "download_started".into(),
        res::str::download_started().format().into(),
    );
    labels.insert(
        "source_files".into(),
        res::str::source_files().format().into(),
    );
    labels.insert("extensions".into(), res::str::extensions().format().into());
    labels.insert(
        "install_extension".into(),
        res::str::install_extension().format().into(),
    );
    labels.insert(
        "extension_hint".into(),
        res::str::extension_hint().format().into(),
    );
    labels.insert(
        "extension_error".into(),
        res::str::extension_error().format().into(),
    );
    labels.insert(
        "storage_error".into(),
        res::str::storage_error().format().into(),
    );
    labels.insert(
        "syntax_error".into(),
        res::str::syntax_error().format().into(),
    );
    labels.insert(
        "remove_extension".into(),
        res::str::remove_extension().format().into(),
    );
    labels.insert(
        "extension_enabled".into(),
        res::str::extension_enabled().format().into(),
    );
    labels.insert("installed".into(), res::str::installed().format().into());
    labels.insert("languages".into(), res::str::languages().format().into());
    labels.insert("themes".into(), res::str::themes().format().into());
    labels.insert("filter".into(), res::str::filter().format().into());
    labels.insert(
        "toggle_fold".into(),
        res::str::toggle_fold().format().into(),
    );
    labels.insert("unfold_all".into(), res::str::unfold_all().format().into());
    serde_json::Value::Object(labels)
}
