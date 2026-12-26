// GO TIME CONNECT - REPORT EXPORTS

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function csvCell(value) {
  let text = String(value ?? "");

  // Prevent spreadsheet formula execution on CSV import.
  if (/^[\s]*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

function toCSV(rows, columns) {
  const header = columns.map(csvCell).join(",");

  const lines = rows.map(row =>
    columns.map(key => csvCell(row[key])).join(",")
  );

  return [header, ...lines].join("\r\n");
}

export const ConnectExports = {
  overview(data) {
    downloadFile(
      "go-time-connect-overview.json",
      JSON.stringify(data, null, 2),
      "application/json"
    );
  },

  activity(rows) {
    downloadFile(
      "go-time-connect-activity.csv",
      toCSV(rows, [
        "day",
        "users",
        "events",
        "logins",
        "message_events",
        "call_events"
      ]),
      "text/csv;charset=utf-8"
    );
  },

  users(rows) {
    downloadFile(
      "go-time-connect-users.csv",
      toCSV(rows, [
        "id",
        "username",
        "display_name",
        "status",
        "created_at",
        "last_activity",
        "activity_events"
      ]),
      "text/csv;charset=utf-8"
    );
  }
};
