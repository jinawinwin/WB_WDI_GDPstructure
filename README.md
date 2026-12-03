# WB WDI: Structure of economy

세계은행 WDI 표 4.2~4.8의 경제구조 지표를 1980~2025년 국가·연도 자료로 제공합니다. [대시보드 열기](https://jinawinwin.github.io/WB_WDI_GDPstructure/)

| 대시보드 탭 | WDI 표 | 데이터 폴더 |
| --- | --- | --- |
| [Value added](https://jinawinwin.github.io/WB_WDI_GDPstructure/#value-added) | 4.2 부가가치 구조 | [data/value-added](data/value-added) |
| [Manufacturing](https://jinawinwin.github.io/WB_WDI_GDPstructure/#manufacturing) | 4.3 제조업 구조 | [data/manufacturing](data/manufacturing) |
| [Merchandise / Exports](https://jinawinwin.github.io/WB_WDI_GDPstructure/#merchandise-exports) | 4.4 상품 수출 구조 | [data/merchandise/exports](data/merchandise/exports) |
| [Merchandise / Imports](https://jinawinwin.github.io/WB_WDI_GDPstructure/#merchandise-imports) | 4.5 상품 수입 구조 | [data/merchandise/imports](data/merchandise/imports) |
| [Services / Exports](https://jinawinwin.github.io/WB_WDI_GDPstructure/#service-exports) | 4.6 상업서비스 수출 구조 | [data/services/exports](data/services/exports) |
| [Services / Imports](https://jinawinwin.github.io/WB_WDI_GDPstructure/#service-imports) | 4.7 상업서비스 수입 구조 | [data/services/imports](data/services/imports) |
| [Demand](https://jinawinwin.github.io/WB_WDI_GDPstructure/#demand) | 4.8 수요 구조 | [data/demand](data/demand) |

## 시각화와 다운로드

- **장기 추이**에 선택 국가와 비교 상대를 겹쳐 볼 수 있습니다. **부문별 비중**은 두 연도의 항목별 값을 비교합니다. **상위 국가**는 선택 연도·지표의 순위를 보여줍니다.
- **두 연도 비교표**에서 국가 검색, 지역·소득그룹 필터와 수치 정렬을 이용할 수 있습니다. 국가 이름을 누르면 해당 국가의 연도별 표를 엽니다.
- 화면 우측 하단의 **그림·표 PDF**는 현재 차트 두 개와 검색·필터·정렬을 적용한 표 전체를 다운받습니다. **장기 Excel**은 활성 표의 46개 연도와 229개 국가·경제권 및 집계, 지표 정의와 공표 범위를 담습니다.
- 표 4.2에서 [2015·2024년 원표 Excel](data/WDI_Table_4_2_2015_2024.xlsx)도 받을 수 있습니다.

## 자료 범위

각 폴더의 `annual.json.gz`는 원자료 값을 유지한 연간 패널입니다. 행 배열의 첫 원소는 연도이며, 이후 값은 `indicators`의 순서와 일치합니다. `metadata.json`은 지표 코드, 단위, 수집일과 첫·마지막 공표연도, 2025년 관측치 수를 제공합니다.

모든 탭의 선택 범위는 1980~2025년입니다. 관측치가 없는 셀은 빈칸입니다. 표 4.3의 2025년 제조업 부가가치 총액에는 관측치가 있으나 업종별 비중은 현재 WDI 수집본에서 2024년까지 확인됩니다. 백분율의 분모는 표와 지표에 따라 GDP, 제조업 부가가치 또는 해당 수출입 총액입니다.

- [WB WDI 원표 목록](https://wdi.worldbank.org/table)
- [WB WDI 일괄 다운로드](https://datatopics.worldbank.org/world-development-indicators/)
- [세계은행 데이터 이용약관](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets)

## 다시 생성

`python3 build.py`로 대시보드를 빌드한 뒤 저장소 루트에서 `python3 -m http.server 8000`으로 열 수 있습니다. [Build WB WDI economy series](https://github.com/jinawinwin/WB_WDI_GDPstructure/actions/workflows/economy-data.yml)를 실행하면 세계은행 일괄 자료에서 7개 표의 원자료와 범위 메타데이터를 다시 생성합니다.
