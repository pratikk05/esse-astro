import {projectType} from './documents/project'
import {postType} from './documents/post'

// Every document type here is a "collection" in Webflow terms. Add more (e.g. testimonials, team)
// by creating a file in ./documents and listing it below.
export const schemaTypes = [projectType, postType]
