import openpyxl

wb = openpyxl.load_workbook(r"c:\Users\84352\Desktop\FileUploadSystem\scripts\\'创新杯'比赛报名信息填写.xlsx")
for name in wb.sheetnames:
    print(f"Sheet: {name}")
ws = wb.active
print(f"Rows: {ws.max_row}, Cols: {ws.max_column}")

# check if team has members (col 12 = member count)
# print tail
for row in ws.iter_rows(min_row=28, max_row=31, values_only=True):
    print(list(row))

# check all sheets
for name in wb.sheetnames:
    s = wb[name]
    print(f"\n--- Sheet '{name}': rows={s.max_row} cols={s.max_column} ---")
    for row in s.iter_rows(min_row=1, max_row=3, values_only=True):
        print(list(row))
