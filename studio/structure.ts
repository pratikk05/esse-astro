import type {StructureResolver} from 'sanity/structure'
import {orderableDocumentListDeskItem} from '@sanity/orderable-document-list'
import {CaseIcon} from '@sanity/icons/Case'
import {DocumentTextIcon} from '@sanity/icons/DocumentText'

// Sidebar: "Selected work" is a drag-and-drop list — the order here is the order on the website.
export const structure: StructureResolver = (S, context) =>
  S.list()
    .title('Content')
    .items([
      orderableDocumentListDeskItem({
        type: 'project',
        title: 'Selected work',
        icon: CaseIcon,
        S,
        context,
      }),
      // Blog: every post on the website, newest first
      S.listItem()
        .title('Blog')
        .icon(DocumentTextIcon)
        .child(
          S.documentTypeList('post')
            .title('Blog')
            .defaultOrdering([{field: 'publishedAt', direction: 'desc'}]),
        ),
      // Any other document types added later appear below automatically
      ...S.documentTypeListItems().filter((item) => !['project', 'post'].includes(item.getId() ?? '')),
    ])
