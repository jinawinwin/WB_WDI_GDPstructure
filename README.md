# World Development Indicators: Structure of value added

세계은행 World Development Indicators의 표 4.2를 바탕으로 명목 GDP와 농림어업·산업·제조업·서비스업의 GDP 비중을 비교합니다.

## 열기 및 Excel 다운로드

1. [GitHub Pages 대시보드](https://jinawinwin.github.io/WB_WDI_GDPstructure/) 또는 `index.html`을 브라우저에서 엽니다. 첫 화면에는 표 4.2의 2015년과 2024년 수치가 표시됩니다. **2015·2024 원표 Excel**은 세계은행 API에 접속하지 않고 내려받을 수 있습니다.
2. **1980–2025 데이터 불러오기**를 누르면 세계은행 공식 자료에서 수집한 5개 지표의 연간 자료를 열고 비교표의 연도를 바꿀 수 있습니다.
3. **1980–2025 Excel**을 누르면 수집한 연간 자료를 사용해 원표, 국가·연도 패널, 출처를 담은 통합문서를 다운로드합니다. 관측값이 없는 셀은 비워 둡니다. 표 및 시계열은 각각 CSV로도 내려받을 수 있습니다.

원표 스냅샷은 2026년 12월 3일 확인한 226행입니다. 영국령 버진아일랜드, 지브롤터, 나우루의 원표 행은 확인하지 못했습니다. 장기 패널의 범위에는 이 경제권도 포함되며, 연간 관측치는 2026년 12월 3일 내려받은 세계은행 WDI 공식 일괄 자료를 사용합니다. 원표와 연간 자료는 개정 시점에 따라 일부 값이 다를 수 있습니다.

- [2015·2024 원표 Excel 내려받기](data/WDI_Table_4_2_2015_2024.xlsx)
- [1980–2025년 연간 패널 Excel과 원자료 다운로드](https://github.com/jinawinwin/WB_WDI_GDPstructure/actions/runs/47064190607#artifacts)

장기 패널에는 229개 국가·경제권 및 집계의 연도별 자료 10,534행이 있습니다.

## GitHub Pages

저장소의 [Pages 설정](https://github.com/jinawinwin/WB_WDI_GDPstructure/settings/pages)에서 **Deploy from a branch**, **main**, **/ (root)** 순으로 선택해 저장합니다.

원본을 수정할 때는 `src/` 또는 `snapshot.json`을 편집한 후 `python3 build.py`를 실행해 `index.html`을 다시 생성합니다. 브라우저에서 별도 패키지 설치 없이 동작합니다.

## 장기 데이터 파일 생성

```sh
python3 scripts/fetch_annual.py build/annual-data.json
node scripts/export_annual.cjs build/annual-data.json build/WDI_Table_4_2_1980-2025.xlsx
```

## 지표와 단위

| 지표 | WDI 코드 | 단위 |
| --- | --- | --- |
| 명목 GDP | NY.GDP.MKTP.CD | 현재 미 달러. 비교표는 십억 달러 |
| 농림어업 | NV.AGR.TOTL.ZS | GDP 대비 % |
| 산업(건설 포함) | NV.IND.TOTL.ZS | GDP 대비 % |
| 제조업 | NV.IND.MANF.ZS | GDP 대비 % |
| 서비스업 | NV.SRV.TOTL.ZS | GDP 대비 % |

제조업은 산업에 포함됩니다. 농림어업·산업·서비스업의 비중 합계는 순생산물세 등으로 인해 100%와 다를 수 있습니다. 세계·지역·소득그룹 집계는 세계은행의 집계 계열을 사용합니다. 2025년 관측치의 제공 여부는 국가와 지표에 따라 다릅니다.

- [World Bank WDI 표 4.2](https://wdi.worldbank.org/table/4.2)
- [World Bank Indicators API](https://datahelpdesk.worldbank.org/knowledgebase/articles/889392)
- [World Bank 데이터 이용약관](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets)
