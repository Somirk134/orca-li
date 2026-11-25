export type JiraSavedFilter = {
  id: string
  name: string
  jql: string
}

export type JiraSavedFilterState = {
  filters: JiraSavedFilter[]
  activeFilterId: string | null
}
